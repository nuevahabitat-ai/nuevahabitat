/**
 * Clasificación de citas del calendario (Visitas / Adquisición / …)
 */
(function () {
  function tituloUpper(v) {
    return String(v?.notas || '').toUpperCase();
  }

  /** @returns {'visita'|'adquisicion'|'disponibilidad'|'otro'} */
  function clasificarCitaVisita(v) {
    const n = tituloUpper(v);
    if (/DISPONIBILIDAD/.test(n) && !/VISITA/.test(n)) return 'disponibilidad';
    if (/ADQUISICI[OÓ]N|VALORACI[OÓ]N|CAPTACI[OÓ]N/.test(n)) return 'adquisicion';
    if (/VISITA/.test(n)) return 'visita';
    if (v?.inmueble_id && (v.inmuebles?.ref || v.inmuebles?.titulo)) return 'visita';
    return 'otro';
  }

  function esCitaAdquisicion(v) {
    return clasificarCitaVisita(v) === 'adquisicion';
  }

  function esCitaVisitaComprador(v) {
    return clasificarCitaVisita(v) === 'visita';
  }

  window.clasificarCitaVisita = clasificarCitaVisita;
  window.esCitaAdquisicion = esCitaAdquisicion;
  window.esCitaVisitaComprador = esCitaVisitaComprador;
})();