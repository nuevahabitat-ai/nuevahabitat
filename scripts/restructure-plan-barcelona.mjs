/**
 * Quita bloques proceso duplicados, inyecta calculadora por plan.
 * Uso: node scripts/restructure-plan-barcelona.mjs
 */
import fs from "fs";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, "..");

const CALC_META = {
  digital: {
    planKey: "digital",
    title: "¿Cuánto ahorras frente a una agencia al 3%?",
    sub: "Compara comisión porcentual (3%–6%) u honorarios fijos de agencia (10.000 € o 15.000 €) + IVA con el plan digital <strong>1.999 € + IVA</strong> (toda España).",
    cta: "/registro?tipo=vender&plan=digital&ciudad=Barcelona",
    ctaLabel: "Contratar venta digital",
    note: "Cálculo orientativo con IVA 21%. NuevaHabitat: honorarios fijos 50 % al contratar y 50 % en escritura.",
    defaultPct: 3,
  },
  comercial: {
    planKey: "comercial",
    title: "Calculadora: digital + comercial vs comisión tradicional",
    sub: "Plan <strong>2.500 € + IVA</strong> en Barcelona con comercial en visitas. Compara con agencia al 3%, al 6% o honorarios fijos de 10.000–15.000 €.",
    cta: "/registro?tipo=vender&plan=digital_comercial_bcn&ciudad=Barcelona",
    ctaLabel: "Contratar digital + comercial",
    note: "Solo Barcelona y área metropolitana. Honorarios vendedor; comprador 0 € en honorarios NH.",
    defaultPct: 3,
  },
  integral: {
    planKey: "integral",
    title: "Ahorro con venta integral (3.500 € + IVA)",
    sub: "Servicio con agente en cada visita. Frente al 3% sobre el precio de venta o a paquetes de 10.000–15.000 € que suelen ofrecer las agencias.",
    cta: "/registro?tipo=vender&plan=integral&ciudad=Barcelona",
    ctaLabel: "Contratar venta integral",
    note: "3.500 € + IVA · 50 % contrato + 50 % escritura. Sin porcentaje sobre el precio del piso.",
    defaultPct: 3,
  },
  reparto: {
    planKey: "reparto",
    title: "Reparto 50/50: coste del vendedor vs agencia",
    sub: "Tú pagas <strong>3.000 € + IVA</strong>; el comprador otros <strong>3.000 € + IVA</strong>. Aquí comparamos solo tu parte con la comisión clásica.",
    cta: "/registro?tipo=vender&plan=reparto_50_50&ciudad=Barcelona",
    ctaLabel: "Contratar reparto 50/50",
    note: "Total intermediación 6.000 € + IVA repartidos. Mismo servicio integral que la clásica.",
    defaultPct: 3,
  },
  clasica: {
    planKey: "clasica",
    title: "Venta clásica 6.000 € + IVA frente al 3%",
    sub: "Honorarios cerrados para el vendedor; comprador sin honorarios NH. Compara con comisión % o importes fijos habituales.",
    cta: "/registro?tipo=vender&plan=clasica&ciudad=Barcelona",
    ctaLabel: "Contratar venta clásica",
    note: "6.000 € + IVA vendedor · 50 % + 50 %. Delegas visitas y negociación al equipo fundador.",
    defaultPct: 3,
  },
};

function renderCalc(planId) {
  const m = CALC_META[planId];
  const active3 = m.defaultPct === 3 ? " is-active" : "";
  const pressed3 = m.defaultPct === 3 ? "true" : "false";
  return `<section class="nh-savings-calc-section nh-savings-calc-section--dark" id="calc-ahorro">
  <div class="container">
    <div class="nh-savings-calc-head fade-up">
      <span class="overline">Comparativa de honorarios</span>
      <h2 class="section-title light">${m.title}</h2>
      <p class="nh-savings-calc-sub light">${m.sub}</p>
    </div>
    <div class="nh-savings-calc fade-up" data-nh-savings-calc data-nh-savings-plan="${m.planKey}">
      <div class="nh-sc-panel nh-sc-panel--controls">
        <div class="nh-sc-field">
          <div class="nh-sc-field-top">
            <label for="nh-sc-precio">Precio de venta estimado</label>
            <output id="nh-sc-precio-label" for="nh-sc-precio" class="nh-sc-price-out">420.000 €</output>
          </div>
          <input type="range" id="nh-sc-precio" class="nh-sc-range" min="150000" max="1500000" step="10000" value="420000" aria-valuemin="150000" aria-valuemax="1500000" aria-valuenow="420000"/>
          <div class="nh-sc-range-labels"><span>150.000 €</span><span>1,5 M€</span></div>
        </div>
        <div class="nh-sc-field">
          <span class="nh-sc-field-label">¿Qué suele cobrar la otra agencia?</span>
          <div class="nh-sc-pct-row" role="group" aria-label="Comisión porcentual">
            <button type="button" class="nh-sc-pct${active3}" data-pct="3" aria-pressed="${pressed3}">3%</button>
            <button type="button" class="nh-sc-pct" data-pct="4" aria-pressed="false">4%</button>
            <button type="button" class="nh-sc-pct" data-pct="5" aria-pressed="false">5%</button>
            <button type="button" class="nh-sc-pct" data-pct="6" aria-pressed="false">6%</button>
          </div>
          <div class="nh-sc-pct-row nh-sc-pct-row--fixed" role="group" aria-label="Honorarios fijos agencia">
            <button type="button" class="nh-sc-pct" data-fixed-eur="10000" aria-pressed="false">10.000 €</button>
            <button type="button" class="nh-sc-pct" data-fixed-eur="15000" aria-pressed="false">15.000 €</button>
          </div>
        </div>
        <p class="nh-sc-note">${m.note}</p>
      </div>
      <div class="nh-sc-panel nh-sc-panel--viz">
        <div class="nh-sc-save-block">
          <span class="nh-sc-save-label">Ahorro estimado</span>
          <div class="nh-sc-save-value" id="nh-sc-save" data-value="0">—</div>
          <span class="nh-sc-save-hint">respecto a la comisión seleccionada</span>
        </div>
        <div class="nh-sc-bars" aria-hidden="true">
          <div class="nh-sc-bar-row">
            <span class="nh-sc-bar-name nh-sc-bar-name--agency" id="nh-sc-bar-agency-name">Agencia tradicional</span>
            <div class="nh-sc-bar-track"><div class="nh-sc-bar-fill nh-sc-bar-fill--agency" id="nh-sc-bar-agency" style="width:50%"></div></div>
            <span class="nh-sc-bar-amount" id="nh-sc-trad">—</span>
          </div>
          <div class="nh-sc-bar-row">
            <span class="nh-sc-bar-name">NuevaHabitat</span>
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
            <span>NuevaHabitat</span>
            <strong>—</strong>
          </div>
        </div>
        <a href="${m.cta}" class="btn btn-gold nh-sc-cta">${m.ctaLabel}</a>
      </div>
    </div>
  </div>
</section>`;
}

const DUPLICATE_PATTERNS = [
  {
    name: "6 pasos Cómo funciona (crema)",
    re: /<section class="lc-section" style="background:var\(--crema\)">\s*<div class="container">\s*<div class="text-center fade-up"[^>]*>\s*<span class="overline">Cómo funciona<\/span>[\s\S]*?<div class="lc-steps lc-steps-6[\s\S]*?<\/section>\s*/g,
  },
  {
    name: "En 4 ideas",
    re: /<section class="lc-section" style="background:var\(--crema\);padding:2\.75rem 0">[\s\S]*?<span class="overline">En 4 ideas<\/span>[\s\S]*?<\/section>\s*/g,
  },
  {
    name: "Recorrido visual nh-vd-flow",
    re: /<section class="lc-section" style="background:var\(--blanco\)">\s*<div class="container fade-up">\s*<div class="text-center"[^>]*>\s*<span class="overline">Recorrido visual<\/span>[\s\S]*?nh-vd-flow[\s\S]*?<\/section>\s*/g,
  },
  {
    name: "6 pasos Proceso venta digital",
    re: /<section class="lc-section" style="background:var\(--crema\)">\s*<div class="container">\s*<div class="text-center fade-up" style="margin-bottom:2rem">\s*<span class="overline">Proceso<\/span>\s*<h2 class="section-title">Cómo funciona la venta digital[\s\S]*?lc-steps-6[\s\S]*?<\/section>\s*/g,
  },
  {
    name: "Cinco pasos resumen comercial",
    re: /<section class="lc-section" style="background:var\(--crema\)">\s*<div class="container">\s*<div class="text-center fade-up" style="margin-bottom:2rem"><span class="overline">Proceso<\/span><h2 class="section-title">Cinco pasos hasta escritura<\/h2>[\s\S]*?iv2500-lc-steps-5[\s\S]*?<\/section>\s*/g,
  },
];

const TARGETS = [
  "venta-digital-barcelona.html",
  "venta-comercial-barcelona.html",
  "venta-integral-barcelona.html",
  "reparto-honorarios-50-50-venta-barcelona.html",
  "venta-clasica-barcelona.html",
];

const PLAN_BY_FILE = {
  "venta-digital-barcelona.html": "digital",
  "venta-comercial-barcelona.html": "comercial",
  "venta-integral-barcelona.html": "integral",
  "reparto-honorarios-50-50-venta-barcelona.html": "reparto",
  "venta-clasica-barcelona.html": "clasica",
};

function ensureCalcMarker(html, planId) {
  const marker = `<!-- NH_PLAN_CALC:${planId} -->`;
  if (html.includes(marker)) return html;
  const endEquipo = new RegExp(`<!-- END nh-equipo:${planId} -->`);
  if (endEquipo.test(html)) {
    return html.replace(endEquipo, `<!-- END nh-equipo:${planId} -->\n\n${marker}`);
  }
  console.warn("No nh-equipo end for", planId);
  return html;
}

function ensureScript(html) {
  const tag = '<script src="js/savings-calculator.js"></script>';
  if (html.includes("savings-calculator.js")) return html;
  return html.replace(
    '<script src="js/main.js"></script>',
    `${tag}\n<script src="js/main.js"></script>`,
  );
}

for (const file of TARGETS) {
  const planId = PLAN_BY_FILE[file];
  const fp = path.join(ROOT, file);
  let html = fs.readFileSync(fp, "utf8");
  let removed = 0;
  for (const { name, re } of DUPLICATE_PATTERNS) {
    const before = html.length;
    html = html.replace(re, "");
    if (html.length !== before) {
      removed++;
      console.log(file, "−", name);
    }
  }
  html = ensureCalcMarker(html, planId);
  const calcBlock = renderCalc(planId);
  const markerRe = new RegExp(`<!-- NH_PLAN_CALC:${planId} -->`);
  if (markerRe.test(html)) {
    html = html.replace(markerRe, calcBlock);
  }
  html = ensureScript(html);
  fs.writeFileSync(fp, html);
  console.log("OK", file, `(dup removed: ${removed})`);
}

require("./build-landings.js").writeSavingsCalcJs();
console.log("Regenerated js/savings-calculator.js");