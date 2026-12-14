/**
 * Genera landings «elige honorarios» por zona desde elige-honorarios-venta-barcelona.html
 * Uso: node scripts/build-elige-honorarios-zonas.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE = path.join(ROOT, 'elige-honorarios-venta-barcelona.html');

const LOCAL_MARK = {
  start: '<!-- BEGIN eh-local -->',
  end: '<!-- END eh-local -->',
};

/** @param {typeof ZONAS[number]} z */
/** @param {typeof ZONAS[number]} z */
function buildFormCopy(z) {
  return `<!-- BEGIN eh-form-copy -->
      <h2>Te llamamos ${z.enZona} con tu reparto de honorarios</h2>
      <p>Cuéntanos tu piso ${z.enZona} y si prefieres <strong>6.000&nbsp;€ + IVA</strong> todo vendedor o <strong>3.000&nbsp;€ + 3.000&nbsp;€</strong> con el comprador. Daniel o Sebastián responden en 24&nbsp;h laborables con valoración orientativa y propuesta clara.</p>
      <p class="eh-form-note">También puedes usar el selector de arriba; el formulario envía la opción que tengas marcada.</p>
      <!-- END eh-form-copy -->`;
}

/** @param {typeof ZONAS[number]} z */
function buildLocalSection(z) {
  const paras = z.localParas.map((p) => `<p>${p}</p>`).join('\n        ');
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
        <a class="eh-local-link" href="${z.linkComprar}">${z.labelComprar}</a>
        <a class="eh-local-link" href="${z.linkPrecio}">${z.labelPrecio}</a>
        <p class="eh-local-note">${z.localNote}</p>
      </aside>
    </div>
  </div>
</section>
${LOCAL_MARK.end}`;
}

/** @type {Array<Record<string, string | string[]>>} */
const ZONAS = [
  {
    slug: 'elige-honorarios-venta-hospitalet-de-llobregat',
    titleIn: "L'Hospitalet de Llobregat",
    navSub: "L'Hospitalet",
    enZona: "en L'Hospitalet de Llobregat",
    areaPhrase: "L'Hospitalet de Llobregat y el Baix Llobregat",
    specialistArea: "L'Hospitalet de Llobregat y ciudades del Baix Llobregat",
    danielArea: "L'Hospitalet, Cornellà y el área metropolitana sur",
    testimonioLoc: "L'Hospitalet",
    mercado: "área metropolitana sur y L'Hospitalet",
    keywords:
      "agencia precio fijo hospitalet, honorarios fijos vender piso hospitalet, repartir honorarios comprador vendedor hospitalet, inmobiliaria sin comisión hospitalet",
    heroImg: 'imagenes/hospitalet1.jpg',
    areaServedJson: "L'Hospitalet de Llobregat",
    waCity: "L'Hospitalet de Llobregat",
    localH2: "Vender en L'Hospitalet de Llobregat: mercado y reparto de honorarios",
    asideLabel: "Otras páginas en L'Hospitalet",
    linkComprar: '/comprar-piso-l-hospitalet-barcelona',
    labelComprar: "Comprar piso en L'Hospitalet con acompañamiento",
    linkPrecio: '/inmobiliaria-precio-fijo-l-hospitalet-barcelona',
    labelPrecio: "Inmobiliaria precio fijo para vender en L'Hospitalet",
    localNote:
      'Esta URL es la landing <strong>«elige honorarios»</strong> (6k o 3k+3k). La tarifa estándar de precio fijo en escritura (3.500&nbsp;€ + IVA) se explica en la página de precio fijo.',
    localParas: [
      'En <strong>L’Hospitalet</strong> el comprador casi siempre compara el mismo día con <strong>Barcelona, Cornellà o Badalona</strong>: Collblanc y la Rambla, Bellvitge, Centre o Can Serra no comparten el mismo €/m². Orientativamente <strong>2.500–3.200&nbsp;€/m²</strong> en 2026; un piso de 80&nbsp;m² puede moverse en rangos muy distintos según planta, ascensor y minutos hasta la L1 o la L5.',
      'Mostrar con claridad si el honorario lo asumes tú (<strong>6.000&nbsp;€ + IVA</strong>) o lo repartes (<strong>3.000&nbsp;€ + 3.000&nbsp;€ + IVA</strong>) ayuda en portales: familias con hipoteca prefieren saber qué pagan de agencia antes de visitar. El servicio es el mismo — valoración, publicación, visitas filtradas y cierre —; cambia solo el mensaje comercial.',
      'Error habitual: etiquetar “cerca de Barcelona” sin barrio ni referencia de finca. Ajustamos el precio de salida a cierres en tu zona (08901–08907), no al anuncio más optimista del municipio limítrofe.',
    ],
  },
  {
    slug: 'elige-honorarios-venta-les-corts-barcelona',
    titleIn: 'Les Corts, Barcelona',
    navSub: 'Les Corts',
    enZona: 'en Les Corts (Barcelona)',
    areaPhrase: 'Les Corts — Zona Universitària, Camp Nou y Pedralbes',
    specialistArea: 'Les Corts y el distrito de Barcelona',
    danielArea: 'Les Corts y Barcelona capital',
    testimonioLoc: 'Les Corts',
    mercado: 'Les Corts y Barcelona',
    keywords:
      'agencia precio fijo les corts, honorarios fijos vender piso les corts barcelona, repartir honorarios comprador vendedor, inmobiliaria precio fijo barcelona',
    heroImg: 'imagenes/lescorts1.jpg',
    areaServedJson: 'Barcelona · Les Corts',
    waCity: 'Les Corts, Barcelona',
    localH2: 'Vender en Les Corts: mercado y reparto de honorarios',
    asideLabel: 'Otras páginas en Les Corts',
    linkComprar: '/comprar-piso-les-corts-barcelona',
    labelComprar: 'Comprar piso en Les Corts con acompañamiento',
    linkPrecio: '/inmobiliaria-precio-fijo-les-corts-barcelona',
    labelPrecio: 'Inmobiliaria precio fijo para vender en Les Corts',
    localNote:
      'Esta URL es la landing <strong>«elige honorarios»</strong> (6k o 3k+3k). La tarifa estándar de precio fijo en escritura (3.500&nbsp;€ + IVA) se explica en la página de precio fijo.',
    localParas: [
      '<strong>Les Corts</strong> mezcla tres mundos en pocos kilómetros: <strong>Zona Universitària</strong> y entorno Camp Nou, vivienda familiar en Maternitat-Sant Ramon y ticket alto en <strong>Pedralbes</strong>. Rangos orientativos <strong>3.400–5.200&nbsp;€/m²</strong>; confundir un piso universitario con uno de Pedralbes alarga la venta semanas.',
      'Quien compra aquí suele tener financiación aprobada y compara con <strong>Sarrià-Sant Gervasi o Esplugues</strong>. Si repartes honorarios con el comprador, conviene dejarlo visible en la ficha: muchos entienden que pagan <strong>3.000&nbsp;€ + IVA</strong> a cambio de cualificación, contratos de arras y coordinación con el banco hasta notaría.',
      'Priorizamos micro-zona (metro, colegio, ruido de Travessera o Diagonal) y un honorario fijo total conocido antes del mandato — no un porcentaje que crece cuando sube el precio de cierre.',
    ],
  },
  {
    slug: 'elige-honorarios-venta-eixample-barcelona',
    titleIn: "l'Eixample, Barcelona",
    navSub: "l'Eixample",
    enZona: "en l'Eixample (Barcelona)",
    areaPhrase: "l'Eixample — Dreta, Esquerra i Sagrada Família",
    specialistArea: "l'Eixample y el centro de Barcelona",
    danielArea: "l'Eixample y Barcelona capital",
    testimonioLoc: "l'Eixample",
    mercado: "l'Eixample y Barcelona",
    keywords:
      "agencia precio fijo eixample barcelona, honorarios fijos vender piso eixample, repartir honorarios comprador vendedor, inmobiliaria sin comisión eixample",
    heroImg: 'imagenes/eixample1.jpg',
    areaServedJson: "Barcelona · l'Eixample",
    waCity: "l'Eixample, Barcelona",
    localH2: "Vender en l'Eixample: mercado y reparto de honorarios",
    asideLabel: "Otras páginas en l'Eixample",
    linkComprar: '/comprar-piso-eixample-barcelona',
    labelComprar: "Comprar piso en l'Eixample con acompañamiento",
    linkPrecio: '/inmobiliaria-precio-fijo-eixample-barcelona',
    labelPrecio: "Inmobiliaria precio fijo para vender en l'Eixample",
    localNote:
      'Esta URL es la landing <strong>«elige honorarios»</strong> (6k o 3k+3k). La tarifa estándar de precio fijo en escritura (3.500&nbsp;€ + IVA) se explica en la página de precio fijo.',
    localParas: [
      "En <strong>l’Eixample</strong> la brecha entre <strong>Dreta</strong>, <strong>Esquerra</strong> y franjas cerca de la Sagrada Família es brutal: <strong>3.800–5.500&nbsp;€/m²</strong> orientativos en 2026, con mucha sensibilidad a estado de finca, ascensor y certificado energético.",
      'El comprador internacional y el local con segunda residencia preguntan si paga honorarios de agencia. Ofrecer <strong>6.000&nbsp;€ + IVA</strong> solo vendedor simplifica el anuncio; el reparto <strong>3.000&nbsp;€ + 3.000&nbsp;€</strong> puede facilitar negociación cuando ambas partes quieren gestión profesional de visitas, ofertas y escritura.',
      'Error frecuente: precio de salida copiado del portal sin distinguir interior de manzana, planta baja comercial o ático reformado. Ajustamos a cierres recientes en tu cuadrante, no a la media del distrito en prensa.',
    ],
  },
  {
    slug: 'elige-honorarios-venta-cornella-de-llobregat',
    titleIn: 'Cornellà de Llobregat',
    navSub: 'Cornellà',
    enZona: 'en Cornellà de Llobregat',
    areaPhrase: 'Cornellà de Llobregat y el Baix Llobregat',
    specialistArea: 'Cornellà de Llobregat y municipios limítrofes',
    danielArea: "Cornellà, L'Hospitalet y el Baix Llobregat",
    testimonioLoc: 'Cornellà',
    mercado: 'Cornellà y el Baix Llobregat',
    keywords:
      'agencia precio fijo cornella, honorarios fijos vender piso cornella, repartir honorarios comprador vendedor cornella, inmobiliaria sin comisión baix llobregat',
    heroImg: 'imagenes/esplugues1.jpg',
    areaServedJson: 'Cornellà de Llobregat',
    waCity: 'Cornellà de Llobregat',
    localH2: 'Vender en Cornellà de Llobregat: mercado y reparto de honorarios',
    asideLabel: 'Otras páginas en Cornellà',
    linkComprar: '/comprar-piso-cornella-barcelona',
    labelComprar: 'Comprar piso en Cornellà con acompañamiento',
    linkPrecio: '/inmobiliaria-precio-fijo-cornella-barcelona',
    labelPrecio: 'Inmobiliaria precio fijo para vender en Cornellà',
    localNote:
      'Esta URL es la landing <strong>«elige honorarios»</strong> (6k o 3k+3k). La tarifa estándar de precio fijo en escritura (3.500&nbsp;€ + IVA) se explica en la página de precio fijo.',
    localParas: [
      '<strong>Cornellà</strong> atrae compradores que buscan <strong>metros y L5</strong> con ticket menor que Barcelona: <strong>Centre</strong>, <strong>Sant Ildefons</strong> y entornos de la Rambla de Cornellà no son el mismo producto. Orientativo <strong>2.600–3.100&nbsp;€/m²</strong>; un 85&nbsp;m² bien situado compite también con <strong>Esplugues o L’Hospitalet</strong> el mismo domingo.',
      'Transparencia en honorarios ayuda: quien compra con hipoteca quiere saber si asumirá <strong>3.000&nbsp;€ + IVA</strong> de agencia o si tu anuncio dice «sin honorarios de comprador» con los <strong>6.000&nbsp;€ + IVA</strong> en tu parte. Mismo expediente, panel vendedor y cierre con FIRMACERT.',
      'Error habitual del vendedor: mezclar perfiles — bloque alto en Sant Ildefons frente a piso bajo en Centre — y recibir visitas que no encajan. Filtramos compradores y alineamos precio a tu barrio concreto.',
    ],
  },
  {
    slug: 'elige-honorarios-venta-badalona',
    titleIn: 'Badalona',
    navSub: 'Badalona',
    enZona: 'en Badalona',
    areaPhrase: 'Badalona y el Barcelonès nord',
    specialistArea: 'Badalona y la costa del Maresme-Barcelonès',
    danielArea: 'Badalona, Santa Coloma y el Barcelonès nord',
    testimonioLoc: 'Badalona',
    mercado: 'Badalona y el Barcelonès nord',
    keywords:
      'agencia precio fijo badalona, honorarios fijos vender piso badalona, repartir honorarios comprador vendedor, inmobiliaria sin comisión badalona',
    heroImg: 'imagenes/barcelona2.jpg',
    areaServedJson: 'Badalona',
    waCity: 'Badalona',
    localH2: 'Vender en Badalona: mercado y reparto de honorarios',
    asideLabel: 'Otras páginas en Badalona',
    linkComprar: '/comprar-piso-badalona-barcelona',
    labelComprar: 'Comprar piso en Badalona con acompañamiento',
    linkPrecio: '/inmobiliaria-precio-fijo-badalona-barcelona',
    labelPrecio: 'Inmobiliaria precio fijo para vender en Badalona',
    localNote:
      'Esta URL es la landing <strong>«elige honorarios»</strong> (6k o 3k+3k). La tarifa estándar de precio fijo en escritura (3.500&nbsp;€ + IVA) se explica en la página de precio fijo.',
    localParas: [
      'En <strong>Badalona</strong> hay mucho stock y mucho comparador: familias que dejan de alquilar en Barcelona miran <strong>Gorg, Centre o Montigalà</strong> por metros y metro (L2, R1). Rangos orientativos <strong>2.650–3.100&nbsp;€/m²</strong> según barrio — Artigues o Sant Roc no se venden con el discurso de Centre.',
      'Definir honorarios fijos antes de publicar evita malentendidos en la visita: <strong>6.000&nbsp;€ + IVA</strong> en vendedor o reparto <strong>3.000&nbsp;€ + 3.000&nbsp;€</strong> cuando el comprador valora acompañamiento en arras, banco y escritura. Cuestión de mensaje, no de recortar servicio.',
      'Priorizamos trayectos reales (trabajo en Barcelona, escuela, playa) y cierres en tu código postal (08911–08917), no el €/m² medio que aparece en titulares de la ciudad vecina.',
    ],
  },
];

function replaceMarkedBlock(html, startMark, endMark, innerHtml, label) {
  const re = new RegExp(`${startMark}[\\s\\S]*?${endMark}`);
  if (!re.test(html)) {
    throw new Error(`Plantilla sin marcadores ${label}`);
  }
  return html.replace(re, innerHtml);
}

function applyCurrentSlug(html, slug) {
  return html
    .replace(
      '<link rel="canonical" href="https://www.nuevahabitat.com/elige-honorarios-venta-barcelona"/>',
      `<link rel="canonical" href="https://www.nuevahabitat.com/${slug}"/>`,
    )
    .replace(
      '<meta property="og:url" content="https://www.nuevahabitat.com/elige-honorarios-venta-barcelona"/>',
      `<meta property="og:url" content="https://www.nuevahabitat.com/${slug}"/>`,
    )
    .replace(
      '"url":"https://www.nuevahabitat.com/elige-honorarios-venta-barcelona"',
      `"url":"https://www.nuevahabitat.com/${slug}"`,
    )
    .replace(
      '<a href="/elige-honorarios-venta-barcelona" aria-current="page">',
      `<a href="/${slug}" aria-current="page">`,
    )
    .replace(
      'data-nh-landing-slug="elige-honorarios-venta-barcelona"',
      `data-nh-landing-slug="${slug}"`,
    );
}

function applyZona(template, z) {
  let html = replaceMarkedBlock(
    template,
    '<!-- BEGIN eh-local -->',
    '<!-- END eh-local -->',
    buildLocalSection(z),
    'eh-local',
  );
  html = replaceMarkedBlock(
    html,
    '<!-- BEGIN eh-form-copy -->',
    '<!-- END eh-form-copy -->',
    buildFormCopy(z),
    'eh-form-copy',
  );
  html = applyCurrentSlug(html, z.slug);

  html = html.replace(
    /<title>Agencia inmobiliaria de precio fijo en Barcelona ·/,
    `<title>Agencia inmobiliaria de precio fijo en ${z.titleIn} ·`,
  );
  html = html.replace(
    /content="Nueva Habitat es una agencia distinta:[^"]+"/,
    `content="Nueva Habitat es una agencia distinta: buen servicio, precio fijo reducido y sin comisiones especulativas. En ${z.titleIn}, 6.000 € + IVA total o reparto 3.000 € vendedor + 3.000 € comprador."`,
  );
  html = html.replace(
    /content="agencia precio fijo barcelona[^"]+"/,
    `content="${z.keywords}"`,
  );
  html = html.replace(
    /"name":"Agencia inmobiliaria de precio fijo en Barcelona · Tú eliges los honorarios"/,
    `"name":"Agencia inmobiliaria de precio fijo en ${z.titleIn} · Tú eliges los honorarios"`,
  );
  html = html.replace(/"areaServed":"Barcelona"/, `"areaServed":"${z.areaServedJson}"`);

  html = html.replace(
    'https://www.nuevahabitat.com/imagenes/familia13.jpg',
    `https://www.nuevahabitat.com/${z.heroImg}`,
  );
  html = html.replaceAll('imagenes/familia13.jpg', z.heroImg);

  html = html.replace(
    '<span class="logo-sub">Barcelona</span>',
    `<span class="logo-sub">${z.navSub}</span>`,
  );

  html = html.replace(
    'llevan tu operación en Barcelona.',
    `llevan tu operación ${z.enZona}.`,
  );
  html = html.replace(
    'especialista en el área de Barcelona y su entorno.',
    `especialista en ${z.areaPhrase}.`,
  );
  html = html.replace(
    'Conocimiento profundo del mercado barcelonés',
    `Conocimiento del mercado de ${z.mercado}`,
  );
  html = html.replace(
    'especializado en Barcelona capital y operaciones',
    `especializado en ${z.danielArea} y operaciones`,
  );
  html = html.replace(
    'equipo de Barcelona que responde cuando lo necesitas.',
    `equipo ${z.enZona} que responde cuando lo necesitas.`,
  );
  html = html.replace(
    'alt="Asesoramiento inmobiliario cercano en Barcelona"',
    `alt="Asesoramiento inmobiliario cercano ${z.enZona}"`,
  );
  html = html.replace(
    '— en Barcelona, sin comisión sorpresa',
    `— ${z.enZona}, sin comisión sorpresa`,
  );
  html = html.replaceAll('Cliente vendedor en Barcelona', `Cliente vendedor ${z.enZona}`);
  html = html.replaceAll('· Barcelona</div>', `· ${z.testimonioLoc}</div>`);
  html = html.replace(
    'equipo en Barcelona con ganas de hacer bien el trabajo',
    `equipo ${z.enZona} con ganas de hacer bien el trabajo`,
  );
  html = html.replace(
    '<p>Honorarios fijos en Barcelona · tú eliges el reparto con el comprador.</p>',
    `<p>Honorarios fijos ${z.enZona} · tú eliges el reparto con el comprador.</p>`,
  );

  const waEnc = encodeURIComponent(
    `Hola, quiero vender en ${z.waCity} con honorarios fijos. Prefiero que pague todo el vendedor (6.000 € + IVA).`,
  );
  html = html.replace(
    /text=Hola%2C%20quiero%20vender%20en%20Barcelona%20con%20honorarios%20fijos[^"]+/,
    `text=${waEnc}`,
  );
  html = html.replace(
    "wa: 'Hola, quiero vender en Barcelona con honorarios fijos. Prefiero que pague todo el vendedor (6.000 € + IVA).',",
    `wa: 'Hola, quiero vender en ${z.waCity} con honorarios fijos. Prefiero que pague todo el vendedor (6.000 € + IVA).',`,
  );
  html = html.replace(
    "wa: 'Hola, quiero vender en Barcelona con honorarios fijos repartidos: 3.000 € + IVA vendedor y 3.000 € + IVA comprador.',",
    `wa: 'Hola, quiero vender en ${z.waCity} con honorarios fijos repartidos: 3.000 € + IVA vendedor y 3.000 € + IVA comprador.',`,
  );

  return html;
}

function main() {
  const template = fs.readFileSync(TEMPLATE, 'utf8');
  for (const z of ZONAS) {
    const out = path.join(ROOT, `${z.slug}.html`);
    const html = applyZona(template, z);
    fs.writeFileSync(out, html, 'utf8');
    console.log('Wrote', path.basename(out));
  }
}

main();