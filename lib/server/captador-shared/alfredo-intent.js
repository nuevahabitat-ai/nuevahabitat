"use strict";
/**
 * Intenciones Alfredo (sincronizado desde Captador; faltaba en el mirror NH).
 */
const { parseCompradorFromText, isCompradorAltaText } = require("./alfredo-parse.js");

function detectAlfredoIntentScored(text) {
  const raw = String(text || "").trim();
  const t = raw.toLowerCase();
  if (!raw) return { intent: "unknown", score: 0 };

  if (/^(?:\/alfredo|\/ayuda|ayuda)\b/.test(t) || t === "ayuda") {
    return { intent: "ayuda", score: 10 };
  }

  if (
    (/(?:lista|listar|listado|hazme|dame|dime|mu[eé]strame|cu[aá]ntos|cu[aá]ntas|n[uú]mero de)/.test(t) &&
      /(?:comprador|compradores|cliente|clientes)/.test(t)) ||
    /compradores activos/.test(t)
  ) {
    return { intent: "listar_compradores", score: 8 };
  }

  if (
    (/(?:lista|listar|cu[aá]ntos|cu[aá]ntas|hazme|alarmas?|seguimientos?)/.test(t) &&
      /(?:seguimiento|particular|alarma)/.test(t) &&
      !isCompradorAltaText(raw))
  ) {
    return { intent: "listar_alarmas", score: 8 };
  }

  if (/seguimiento particular\b/i.test(raw) || /^seguimiento\s+[\wáéíóúñ]+:/i.test(raw)) {
    return { intent: "seguimiento_particular", score: 7 };
  }

  if (/nota comprador|seguimiento\s+[\wáéíóúñ]+:/i.test(raw)) {
    return { intent: "nota_comprador", score: 7 };
  }

  if (isCompradorAltaText(raw) || /nuevo comprador|\/comprador\b|\/nuevo\b/i.test(raw)) {
    return { intent: "crear_comprador", score: 9 };
  }

  return { intent: "unknown", score: 0 };
}

async function resolveAlfredoIntent(text) {
  return detectAlfredoIntentScored(text).intent;
}

function parseCompradorForIntent(text) {
  return parseCompradorFromText(text);
}

exports.detectAlfredoIntentScored = detectAlfredoIntentScored;
exports.resolveAlfredoIntent = resolveAlfredoIntent;
exports.parseCompradorForIntent = parseCompradorForIntent;