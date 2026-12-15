/**
 * Inyecta sección cobertura (España + barrios) en landings plan Barcelona.
 * Uso: node scripts/inject-nh-zonas.mjs
 */
import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");
const BARRIOS = JSON.parse(
  fs.readFileSync(path.join(ROOT, "data/barcelona-barrios-seo.json"), "utf8")
);

const ES_CIUDADES = [
  { name: "Madrid", href: "/venta-digital-madrid" },
  { name: "Valencia", href: "/venta-digital-valencia" },
  { name: "Sevilla", href: "/venta-digital-sevilla" },
  { name: "Málaga", href: "/venta-digital-malaga" },
  { name: "Bilbao", href: "/venta-digital-bilbao" },
  { name: "Zaragoza", href: "/venta-digital-zaragoza" },
  { name: "Alicante", href: "/venta-digital-alicante" },
  { name: "Murcia", href: "/venta-digital-murcia" },
];

const MARKER = /<!-- NH_ZONAS:([\w-]+) -->/;

function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;");
}

function barrioCards() {
  return BARRIOS.map(
    (b) => `<a class="nh-barrio-card" href="${esc(b.href)}">
      <img class="nh-barrio-card__avatar" src="${esc(b.img)}" alt="Vender piso en ${esc(b.name)}, Barcelona" width="88" height="88" loading="lazy" decoding="async"/>
      <span class="nh-barrio-card__name">${esc(b.name)}</span>
      <span class="nh-barrio-card__cta">Guía del barrio</span>
    </a>`
  ).join("\n      ");
}

function sectionDigital() {
  const chips = ES_CIUDADES.map(
    (c) => `<a href="${c.href}">${esc(c.name)}</a>`
  ).join("\n        ");
  return `<section class="nh-zonas-section" id="cobertura-zonas">
  <div class="container">
    <h2 class="nh-zonas-kicker">Cobertura nacional</h2>
    <p class="nh-zonas-lead" style="margin-top:0">El <strong>plan digital (1.999 € + IVA)</strong> opera en <strong>toda España</strong>: mismos honorarios, panel vendedor, publicación en Idealista y pisos.com y filtro de compradores. Esta página profundiza en <strong>Barcelona</strong>; si tu piso está en otra ciudad, el servicio es el mismo.</p>
    <div class="nh-cobertura-es fade-up">
      <h3>Venta digital en 39 ciudades</h3>
      <p>Contratas online desde cualquier provincia. En el registro eliges ciudad; el equipo NH gestiona valoración remota, anuncio y visitas que tú recibes en casa.</p>
      <div class="nh-ciudades-chips" aria-label="Ciudades con venta digital">
        ${chips}
      </div>
      <a href="/venta-digital" class="btn btn-gold">Ver mapa de ciudades en España</a>
    </div>
    <div class="text-center fade-up" style="max-width:720px;margin:0 auto 1.5rem">
      <h2 class="nh-zonas-kicker">Barcelona ciudad y área metropolitana</h2>
      <h2 class="section-title" style="font-family:var(--font-serif);font-size:clamp(1.75rem,4vw,2.2rem);font-weight:500;margin:0 0 .75rem">Barrios y municipios (enlace por zona)</h2>
      <p style="color:var(--gris-texto);line-height:1.7;margin:0">Para SEO y contexto local, cada guía explica precios orientativos y cómo encaja el plan digital en tu micro-zona. El servicio es idéntico en todos:</p>
    </div>
    <div class="nh-barrio-cards-grid fade-up" role="list">
      ${barrioCards()}
    </div>
    <p class="nh-zonas-footnote text-center">¿Tu barrio no está en la rejilla? <a href="/contacto">Escríbenos</a> — en Barcelona casi siempre hay guía o la publicamos.</p>
  </div>
</section>`;
}

function sectionBarcelonaOnly(planLabel) {
  return `<section class="nh-zonas-section" id="cobertura-zonas">
  <div class="container">
    <div class="text-center fade-up" style="max-width:720px;margin:0 auto 1.5rem">
      <p class="nh-zonas-kicker">Solo Barcelona y área metropolitana</p>
      <h2 class="section-title" style="font-family:var(--font-serif);font-size:clamp(1.75rem,4vw,2.2rem);font-weight:500;margin:0 0 .75rem">Barrios donde damos ${esc(planLabel)}</h2>
      <p style="color:var(--gris-texto);line-height:1.7;margin:0">Este plan es presencial en Barcelona: valoración in situ, visitas con agente y cierre desde Les Corts. Cada tarjeta enlaza a la guía del barrio (precio fijo, mismo equipo):</p>
    </div>
    <div class="nh-barrio-cards-grid fade-up" role="list">
      ${barrioCards()}
    </div>
    <p class="nh-zonas-footnote text-center">¿Buscas vender en otra ciudad con honorarios fijos? Mira el <a href="/venta-digital">plan digital en toda España</a>.</p>
  </div>
</section>`;
}

const PLAN_LABELS = {
  comercial: "servicio digital + comercial",
  integral: "venta integral",
  reparto: "reparto 50/50",
  clasica: "venta clásica",
};

const TARGETS = [
  { file: "venta-digital-barcelona.html", mode: "digital" },
  { file: "venta-comercial-barcelona.html", mode: "comercial" },
  { file: "venta-integral-barcelona.html", mode: "integral" },
  { file: "reparto-honorarios-50-50-venta-barcelona.html", mode: "reparto" },
  { file: "venta-clasica-barcelona.html", mode: "clasica" },
];

function htmlForMode(mode) {
  if (mode === "digital") return sectionDigital();
  return sectionBarcelonaOnly(PLAN_LABELS[mode] || mode);
}

function ensureCssLink(html) {
  const link = '<link rel="stylesheet" href="css/nh-zonas-barrio-cards.css" />';
  if (html.includes("nh-zonas-barrio-cards.css")) return html;
  if (html.includes("nh-servicio-5pasos.css")) {
    return html.replace(
      '<link rel="stylesheet" href="css/nh-servicio-5pasos.css" />',
      '<link rel="stylesheet" href="css/nh-servicio-5pasos.css" />\n  ' + link
    );
  }
  if (html.includes("</head>")) {
    return html.replace("</head>", `  ${link}\n</head>`);
  }
  return html;
}

for (const { file, mode } of TARGETS) {
  const fp = path.join(ROOT, file);
  let html = fs.readFileSync(fp, "utf8");
  const block = htmlForMode(mode);

  if (MARKER.test(html)) {
    html = html.replace(MARKER, block);
  } else {
    console.warn(`${file}: falta marcador <!-- NH_ZONAS:${mode} -->`);
    continue;
  }
  html = ensureCssLink(html);
  fs.writeFileSync(fp, html);
  console.log("OK", file);
}