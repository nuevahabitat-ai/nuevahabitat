/**
 * Prueba del parser de Kelify del panel con fichas REALES (esta maquina si
 * llega a Kelify; el VPS recibe 403).
 */
import { parseFromHtml } from "../api/import-particular.js";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const urls = [
  "https://kelify.com/venta/pisos/barcelona/piso-en-carrer-de-josep-serrano-47-0C4FPrJA77P",
  "https://kelify.com/venta/pisos/barcelona/piso-en-carrer-de-la-seu-d-urgell-52-1nP3sB2h9Ck",
];

for (const url of urls) {
  const r = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow" });
  const html = await r.text();
  console.log("\n=====", url.slice(0, 80));
  console.log("HTTP", r.status, "| html", html.length);
  if (r.status !== 200) continue;
  const d = parseFromHtml(html, "kelify", url);
  console.log("  titulo      :", d.titulo);
  console.log("  precio      :", d.precio, "| m2:", d.m2, "| hab:", d.habitaciones, "| banos:", d.banos);
  console.log("  zona        :", JSON.stringify(d.zona));
  console.log("  barrio      :", JSON.stringify(d.barrio));
  console.log("  distrito    :", JSON.stringify(d.distrito ?? null));
  console.log("  municipio   :", JSON.stringify(d.municipio));
  console.log("  direccion   :", JSON.stringify(d.direccion));
  console.log("  contacto    :", JSON.stringify(d.contacto_nombre));
  console.log("  telefono    :", JSON.stringify(d.telefono));
  console.log("  descripcion :", (d.descripcion || "").slice(0, 70), "...");
}
