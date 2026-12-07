/**
 * Test del barrio/zona que se importan de una ficha de Kelify.
 *
 * BUG QUE ARREGLA (7-dic-2026): el parser cogía el trozo de la coma
 * ANTERIOR al final del <title>, que en "Venta de Piso en Calle de Jaume
 * Balmes, 77, Plaça Catalunya - Vinyets" es el NÚMERO DE PORTAL ("77").
 * Medido en producción: 92 de las últimas 300 fichas de Kelify tenían el
 * barrio = "77", "51", "13"…
 *
 * Además el breadcrumb solo se leía cuando la ciudad era "Barcelona", así que
 * en Sant Boi, Gavà, L'Hospitalet… no salía nada.
 *
 *   node scripts/test-kelify-barrio.mjs
 */
import assert from "node:assert";

const SAN_BOI_HTML = `
<html><head>
<title>Venta de Piso en Calle de Jaume Balmes, 77, Plaça Catalunya - Vinyets, Plaça Catalunya - Vinyets | 430.000 € | Kelify</title>
<script type="application/ld+json">
{"@context":"https://schema.org","@graph":[
 {"@type":"BreadcrumbList","itemListElement":[
   {"@type":"ListItem","position":1,"name":"Inicio"},
   {"@type":"ListItem","position":2,"name":"Venta de particulares"},
   {"@type":"ListItem","position":3,"name":"Sant Boi de Llobregat"},
   {"@type":"ListItem","position":4,"name":"Plaça Catalunya - Vinyets"},
   {"@type":"ListItem","position":5,"name":"Piso en Calle Jaume Balmes, 77, Plaça Catalunya - Vinyets"}
 ]}
]}
</script></head><body></body></html>`;

const BARCELONA_HTML = `
<html><head>
<title>Venta de Piso en Calle de Concepción Arenal, 75, El Congrés i els Indians, el Congrés i els Indians, Barcelona | 340.000 € | Kelify</title>
<script type="application/ld+json">
{"@context":"https://schema.org","@graph":[
 {"@type":"BreadcrumbList","itemListElement":[
   {"@type":"ListItem","position":1,"name":"Inicio"},
   {"@type":"ListItem","position":2,"name":"Venta de particulares"},
   {"@type":"ListItem","position":3,"name":"Barcelona"},
   {"@type":"ListItem","position":4,"name":"Sant Andreu"},
   {"@type":"ListItem","position":5,"name":"el Congrés i els Indians"},
   {"@type":"ListItem","position":6,"name":"Piso en Calle de Concepción Arenal, 75"}
 ]}
]}
</script></head><body></body></html>`;

/** Sin breadcrumb: solo el <title> (fallback). */
const SOLO_TITULO_HTML = `
<html><head>
<title>Venta de Piso en Calle de Padilla, 190, La Sagrada Família, la Sagrada Família, Barcelona | 650.000 € | Kelify</title>
</head><body></body></html>`;

function decodeHtml(s) {
  return String(s || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

/** Copia exacta de la lógica de enrichKelify() en api/import-particular.js. */
export function barrioDeKelify(html) {
  const out = { barrio: "", zona: "", municipio: "", distrito: "" };
  const blocks = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];
  for (const block of blocks) {
    try {
      const data = JSON.parse(block.replace(/<\/?script[^>]*>/gi, "").trim());
      const graph = Array.isArray(data) ? data : (data["@graph"] ?? [data]);
      const bc = graph.find((g) => (g["@type"] || "") === "BreadcrumbList");
      if (!bc || !Array.isArray(bc.itemListElement)) continue;
      const names = bc.itemListElement.map((i) => String(i.name || "").trim()).filter(Boolean);
      const iPart = names.findIndex((n) => /particulares$/i.test(n));
      const idx = iPart >= 0 ? iPart + 1 : names.findIndex((n) => n === "Barcelona");
      if (idx >= 0) {
        out.municipio = out.municipio || names[idx];
        const niveles = names
          .slice(idx + 1)
          .filter(
            (n) =>
              !/^(piso|ático|atico|chalet|casa|local|d[uú]plex|estudio|planta baja|ad[aó]sado)\b/i.test(n)
          );
        const barrio = niveles.length ? niveles[niveles.length - 1] : "";
        const distrito = niveles.length > 1 ? niveles[niveles.length - 2] : "";
        if (barrio) {
          out.barrio = out.barrio || barrio;
          out.zona = out.zona || barrio;
        }
        if (distrito && barrio && distrito !== barrio) out.distrito = out.distrito || distrito;
      }
      break;
    } catch (_) {
      /* siguiente bloque */
    }
  }

  if (!out.barrio) {
    const t = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "";
    const esNumero = (s) => /^\d+[a-z]?$/i.test(String(s || "").trim());
    const trozos = t
      .split("|")[0]
      .split(",")
      .map((s) => decodeHtml(s).trim())
      .filter(Boolean);
    const iNum = trozos.map(esNumero).lastIndexOf(true);
    let barrio = "";
    if (iNum >= 0 && trozos[iNum + 1]) barrio = trozos[iNum + 1];
    else if (trozos.length >= 2) barrio = trozos[trozos.length - 2];
    if (
      barrio &&
      !esNumero(barrio) &&
      !/^(calle|carrer|avenida|avinguda|plaza|plaça|passeig|paseo|ronda|gran via|traves)/i.test(barrio)
    ) {
      out.barrio = out.barrio || barrio;
      out.zona = out.zona || barrio;
    }
  }
  return out;
}

let fallos = 0;
function check(nombre, cond, extra) {
  if (cond) {
    console.log("  OK   " + nombre);
  } else {
    fallos++;
    console.log("  FALLO " + nombre + (extra ? " -> " + extra : ""));
  }
}

console.log("=== barrio y zona de una ficha de Kelify ===");

const sb = barrioDeKelify(SAN_BOI_HTML);
check("Sant Boi: el barrio NO es el numero de portal", sb.barrio !== "77", JSON.stringify(sb));
check("Sant Boi: el barrio es 'Plaça Catalunya - Vinyets'", sb.barrio === "Plaça Catalunya - Vinyets", JSON.stringify(sb));
check("Sant Boi: el municipio es 'Sant Boi de Llobregat'", sb.municipio === "Sant Boi de Llobregat", JSON.stringify(sb));
check("Sant Boi: la zona es el barrio", sb.zona === sb.barrio, JSON.stringify(sb));

const bc = barrioDeKelify(BARCELONA_HTML);
check("Barcelona: el barrio es 'el Congrés i els Indians'", bc.barrio === "el Congrés i els Indians", JSON.stringify(bc));
check("Barcelona: el distrito es 'Sant Andreu'", bc.distrito === "Sant Andreu", JSON.stringify(bc));
check("Barcelona: el municipio es 'Barcelona'", bc.municipio === "Barcelona", JSON.stringify(bc));

const st = barrioDeKelify(SOLO_TITULO_HTML);
check("sin breadcrumb: el barrio sale del <title>", st.barrio.toLowerCase() === "la sagrada família", JSON.stringify(st));
check("sin breadcrumb: el barrio NO es un numero", !/^\d+$/.test(st.barrio), JSON.stringify(st));

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
assert.strictEqual(fallos, 0, "hay fallos en el test de barrio de Kelify");
