/**
 * Banners «WhatsApp o llama ahora» en landings plan Barcelona.
 * Uso: node scripts/inject-nh-contact-banners.mjs
 */
import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");

const TEAM = {
  sebastian: {
    name: "Sebastián",
    role: "CEO · socio fundador",
    tel: "+34603656587",
    display: "603 656 587",
    wa: "34603656587",
  },
  daniel: {
    name: "Daniel",
    role: "CEO · socio fundador",
    tel: "+34643877644",
    display: "643 877 644",
    wa: "34643877644",
  },
};

const PLAN_MSG = {
  digital:
    "Hola, vengo de la web — me interesa el plan venta 100% digital (Barcelona/España).",
  comercial:
    "Hola, vengo de la web — me interesa digital + comercial en Barcelona.",
  integral: "Hola, vengo de la web — me interesa la venta integral Barcelona.",
  reparto: "Hola, vengo de la web — me interesa el reparto honorarios 50/50.",
  clasica: "Hola, vengo de la web — me interesa la venta clásica Barcelona.",
};

function waUrl(wa, planId, who) {
  const base = `Hola ${who}, ${PLAN_MSG[planId] || PLAN_MSG.integral}`;
  return `https://wa.me/${wa}?text=${encodeURIComponent(base)}`;
}

function personCard(person, planId, prefix) {
  const p = TEAM[person];
  return `<article class="nh-team-contact-card">
      <h3>${p.name}</h3>
      <p class="nh-team-contact-card__role">${p.role}</p>
      <a href="tel:${p.tel}" class="nh-team-contact-card__tel nh-call-link" data-nh-call="${prefix}-tel-${person}">${p.display}</a>
      <p class="nh-team-contact-card__call-label">Llama ahora</p>
      <a href="${waUrl(p.wa, planId, p.name)}" class="btn btn-gold nh-team-contact-card__wa lc-wa-banner-btn" data-nh-wa-custom="1" data-nh-call="${prefix}-wa-${person}" target="_blank" rel="noopener">Enviar WhatsApp</a>
    </article>`;
}

function renderBanner(planId, placement, theme) {
  const titles = {
    top: "Contacta con el equipo de Nueva Hábitat",
    mid: "¿Te encaja el plan? Escríbenos o llama",
    foot: "Hablamos antes de contratar — sin compromiso",
  };
  const subs = {
    top: "Daniel y Sebastián, desde Les Corts. Lun–sáb 9–20h.",
    mid: "Resolvemos dudas de honorarios, visitas y plazos en Barcelona.",
    foot: "WhatsApp o teléfono directo. Mismo equipo hasta notaría.",
  };
  const cream = theme === "prefaq";
  const cls = cream ? "lc-call-banner lc-call-banner--prefaq" : "lc-call-banner";
  const prefix = `contact-${placement}-${planId}`;
  return `<section class="${cls} nh-team-contact-banner" id="contacto-equipo${placement === "top" ? "" : "-" + placement}" data-nh-contact="${placement}">
  <div class="container">
    <div class="nh-team-contact fade-up">
      <div class="nh-team-contact__intro">
        <span class="overline">Equipo fundador · Barcelona</span>
        <p class="lc-call-banner__title">${titles[placement]}</p>
        <p class="lc-call-banner__sub">${subs[placement]}</p>
      </div>
      <div class="nh-team-contact__cards">
        ${personCard("sebastian", planId, prefix)}
        ${personCard("daniel", planId, prefix)}
      </div>
    </div>
  </div>
</section>`;
}

const FILES = {
  "venta-digital-barcelona.html": "digital",
  "venta-comercial-barcelona.html": "comercial",
  "venta-integral-barcelona.html": "integral",
  "reparto-honorarios-50-50-venta-barcelona.html": "reparto",
  "venta-clasica-barcelona.html": "clasica",
};

function stripOld(html) {
  return html
    .replace(/<section class="lc-gestor-wa-strip[\s\S]*?<\/section>\s*/g, "")
    .replace(
      /<section class="lc-call-banner[^"]*nh-team-contact-banner[\s\S]*?<\/section>\s*/g,
      "",
    );
}

function ensureCss(html) {
  const link = '<link rel="stylesheet" href="css/nh-team-contact.css" />';
  if (html.includes("nh-team-contact.css")) return html;
  if (html.includes("nh-zonas-barrio-cards.css")) {
    return html.replace(
      '<link rel="stylesheet" href="css/nh-zonas-barrio-cards.css" />',
      '<link rel="stylesheet" href="css/nh-zonas-barrio-cards.css" />\n  ' + link,
    );
  }
  if (html.includes("eh-equipo.css")) {
    return html.replace(
      '<link rel="stylesheet" href="css/eh-equipo.css" />',
      '<link rel="stylesheet" href="css/eh-equipo.css" />\n  ' + link,
    );
  }
  return html.replace("</head>", `  ${link}\n</head>`);
}

function ensureBodyAttrs(html, slug) {
  if (html.includes("data-nh-cluster")) return html;
  return html.replace(
    '<body class="eh-page">',
    `<body class="eh-page" data-nh-cluster="venta-plan" data-nh-landing-slug="${slug.replace(".html", "")}">`,
  );
}

function ensureLandingTools(html) {
  const tag = '<script src="js/landing-tools.js"></script>';
  if (html.includes("landing-tools.js")) return html;
  return html.replace(
    '<script src="js/main.js"></script>',
    `${tag}\n<script src="js/main.js"></script>`,
  );
}

const NAV_TELS = `<span class="nav-tels"><a href="tel:+34603656587" class="nh-call-link nav-tel" data-nh-call="header">603 656 587</a> · <a href="tel:+34643877644" class="nh-call-link nav-tel" data-nh-call="header">643 877 644</a></span>`;

function ensureNavPhones(html) {
  if (html.includes("class=\"nav-tels\"")) return html;
  return html.replace(/<div class="nav-actions">/, `<div class="nav-actions">${NAV_TELS}`);
}

function insertAfterPlanesNav(html, block) {
  const re =
    /(<section class="lc-section" style="background:var\(--negro\);padding:2\.5rem 0">[\s\S]*?<\/section>\s*)/;
  if (re.test(html)) return html.replace(re, `$1\n${block}\n`);
  return html.replace(
    /<!-- BEGIN nh-cinco-pasos/,
    `${block}\n\n<!-- BEGIN nh-cinco-pasos`,
  );
}

function insertAfterCalc(html, block) {
  const idx = html.indexOf('id="calc-ahorro"');
  if (idx === -1) return html;
  const after = html.indexOf("</section>", idx);
  if (after === -1) return html;
  const end = after + "</section>".length;
  return html.slice(0, end) + "\n\n" + block + "\n" + html.slice(end);
}

function insertBeforeFinalCta(html, block) {
  const re =
    /<section class="lc-section" style="background:var\(--negro\);color:#fff;text-align:center">/;
  if (re.test(html)) return html.replace(re, `${block}\n\n$&`);
  return html.replace(/<footer>/, `${block}\n\n<footer>`);
}

for (const [file, planId] of Object.entries(FILES)) {
  const fp = path.join(ROOT, file);
  let html = fs.readFileSync(fp, "utf8");
  html = stripOld(html);
  const top = renderBanner(planId, "top", "dark");
  const mid = renderBanner(planId, "mid", "prefaq");
  const foot = renderBanner(planId, "foot", "dark");
  html = insertAfterPlanesNav(html, top);
  html = insertAfterCalc(html, mid);
  html = insertBeforeFinalCta(html, foot);
  html = ensureCss(html);
  html = ensureBodyAttrs(html, file);
  html = ensureLandingTools(html);
  html = ensureNavPhones(html);
  fs.writeFileSync(fp, html);
  console.log("OK contact banners", file);
}