/** Matching comprador ↔ inmueble con scoring (panel + admin) */
window.nhMatching = {
  /** Alias y zonas vecinas para matching flexible */
  ZONA_GROUPS: {
    eixample: ['eixample', 'sagrada familia', 'dreta', 'esquerra', '08007', '08009'],
    gracia: ['gracia', 'gràcia', 'vila de gracia', 'camp d en grassa'],
    les_corts: ['les corts', 'numancia', 'zona universitaria', 'camp nou', '08028'],
    sant_marti: ['sant marti', 'sant martí', 'poblenou', 'clot', 'sagrera', '22@', 'diagonal mar', 'el besos'],
    sant_andreu: ['sant andreu', 'bon pastor', 'la sagrera', 'trinitat vella'],
    horta: ['horta', 'guinardo', 'guinardó', 'montbau', 'valldaura'],
    nou_barris: ['nou barris', 'roquetes', 'verdum', 'trinitat vella', 'porta'],
    l_hospitalet: [
      'hospitalet',
      "l'hospitalet",
      'bellvitge',
      'pubilla cases',
      'la torrassa',
      'torrassa',
      'collblanc',
      'florida',
      'gornal',
      'sant josep',
      '08901',
      '08902',
      '08903',
    ],
    badalona: ['badalona', 'montgat', 'litoral norte', '08911', '08912', '08915'],
    cornella: ['cornella', 'cornellà', '08940'],
    area_metro: ['area metropolitana', 'área metropolitana', 'metro barcelona', 'baix llobregat', 'besos'],
  },

  METRO_MUNICIPIOS: ['badalona', "l'hospitalet", 'hospitalet', 'cornella', 'cornellà', 'esplugues', 'sant just', 'santa coloma'],

  PRESUPUESTO_BAND_RATIO: 0.9,
  PRESUPUESTO_BAND_GAP_EUR: 40000,
  ZONA_GENERIC: new Set([
    'barcelona',
    'bcn',
    'area metropolitana',
    'metro barcelona',
    'cataluna',
    'catalunya',
    'espana',
    'españa',
    'catalonia',
  ]),

  normalize(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  },

  expandZonaTerms(zonaBuscada) {
    const base = this.normalize(zonaBuscada);
    if (!base) return [];
    const terms = new Set([base]);
    base.split(/[,·/\s]+/).filter((t) => t.length >= 3).forEach((t) => terms.add(t));
    Object.entries(this.ZONA_GROUPS).forEach(([, aliases]) => {
      const hit = aliases.some((a) => base.includes(this.normalize(a)) || this.normalize(a).includes(base));
      if (hit) aliases.forEach((a) => terms.add(this.normalize(a)));
    });
    if (/area metropolitana|metro barcelona|baix llobregat/.test(base)) {
      this.METRO_MUNICIPIOS.forEach((m) => terms.add(this.normalize(m)));
    }
    return [...terms];
  },

  specificZonaTerms(zonaBuscada) {
    return this.expandZonaTerms(zonaBuscada).filter(
      (t) => t.length >= 3 && !this.ZONA_GENERIC.has(t) && !/^\d{5}$/.test(t)
    );
  },

  haystackMatchesTerm(haystack, barrio, municipio, term) {
    if (term.length < 3) return false;
    const b = this.normalize(barrio || '');
    const m = this.normalize(municipio || '');
    if (haystack.includes(term) || term.includes(haystack)) return true;
    if (b.length >= 3 && (b.includes(term) || term.includes(b))) return true;
    if (m.length >= 3 && (m.includes(term) || term.includes(m))) return true;
    return false;
  },

  zonaCoincide(zonaBuscada, barrio, municipio) {
    if (!zonaBuscada || !String(zonaBuscada).trim()) return true;
    const haystack = this.normalize(`${barrio || ''} ${municipio || ''}`);
    if (!haystack || haystack.length < 2) return this.normalize(zonaBuscada).length < 3;
    const specific = this.specificZonaTerms(zonaBuscada);
    if (specific.length > 0) {
      return specific.some((t) => this.haystackMatchesTerm(haystack, barrio, municipio, t));
    }
    const terms = this.expandZonaTerms(zonaBuscada);
    return terms.some((t) => this.haystackMatchesTerm(haystack, barrio, municipio, t));
  },

  effectivePresupuestoMin(comprador) {
    const pMinRaw = comprador?.presupuesto_min != null ? Number(comprador.presupuesto_min) : null;
    const pMaxRaw = comprador?.presupuesto_max != null ? Number(comprador.presupuesto_max) : null;
    const pMin = Number.isFinite(pMinRaw) && pMinRaw > 0 ? pMinRaw : null;
    const pMax = Number.isFinite(pMaxRaw) && pMaxRaw > 0 ? pMaxRaw : null;
    if (pMin != null) return pMin;
    if (pMax == null) return null;
    const byRatio = Math.round(pMax * this.PRESUPUESTO_BAND_RATIO);
    const byGap = Math.round(pMax - this.PRESUPUESTO_BAND_GAP_EUR);
    return Math.max(byRatio, byGap);
  },

  presupuestoEnRango(comprador, precio) {
    const p = Number(precio);
    if (!Number.isFinite(p) || p <= 0) return { ok: true };
    const pMax = comprador?.presupuesto_max != null ? Number(comprador.presupuesto_max) : null;
    if (Number.isFinite(pMax) && pMax > 0 && p > pMax * 1.12) {
      return { ok: false, reason: 'Fuera de presupuesto (por encima del máximo)' };
    }
    const floor = this.effectivePresupuestoMin(comprador);
    if (floor != null && p < floor) {
      return { ok: false, reason: 'Precio muy por debajo del target del comprador' };
    }
    return { ok: true };
  },

  tipoCoincide(tipoBuscado, tipoInmueble) {
    if (!tipoBuscado || !String(tipoBuscado).trim()) return true;
    const want = this.normalize(tipoBuscado);
    const have = this.normalize(tipoInmueble || 'piso');
    if (want === have) return true;
    const map = {
      piso: ['piso', 'atico', 'ático', 'duplex', 'dúplex', 'estudio'],
      casa: ['casa', 'chalet', 'adosado', 'unifamiliar'],
      local: ['local', 'comercial', 'negocio'],
    };
    const group = Object.entries(map).find(([, vals]) => vals.some((v) => want.includes(v)));
    if (!group) return have.includes(want) || want.includes(have);
    return group[1].some((v) => have.includes(v));
  },

  scorePresupuesto(presupuestoMax, precio) {
    if (presupuestoMax == null || precio == null) return 20;
    const max = Number(presupuestoMax);
    const p = Number(precio);
    if (!Number.isFinite(max) || !Number.isFinite(p)) return 15;
    if (p <= max) {
      const ratio = p / max;
      if (ratio < this.PRESUPUESTO_BAND_RATIO) return -999;
      return ratio >= 0.95 ? 30 : 25;
    }
    const over = (p - max) / max;
    if (over > 0.12) return -999;
    if (over <= 0.05) return 18;
    if (over <= 0.08) return 10;
    return 4;
  },

  parsePlantaNum(planta) {
    const s = this.normalize(String(planta || ''));
    if (!s) return null;
    if (/^(bajo|bajos|planta baja|pb)\b/.test(s) || s === '0') return 0;
    if (/entresuelo|entre\s*suelo/.test(s)) return 1;
    if (/atico|ático|attic/.test(s)) return 10;
    const ord = s.match(/(\d+)\s*(?:ª|a|er|do|ro|th)?/);
    if (ord) return parseInt(ord[1], 10);
    const any = s.match(/(\d+)/);
    return any ? parseInt(any[1], 10) : null;
  },

  scoreAscensorPlanta(comprador, inmueble) {
    if (comprador.ascensor) {
      if (!inmueble.ascensor) return { reject: true, reason: 'Sin ascensor' };
      return { score: 8, reason: 'Con ascensor' };
    }
    if (inmueble.ascensor) return { score: 5, reason: 'Con ascensor (no exigido)' };
    const max = comprador.planta_max_sin_ascensor;
    if (max == null || max === '') return { score: 3, reason: 'Sin ascensor OK' };
    const maxN = Number(max);
    if (!Number.isFinite(maxN)) return { score: 3, reason: 'Sin ascensor OK' };
    const floor = this.parsePlantaNum(inmueble.planta);
    if (floor == null) return { score: 2, reason: 'Planta no indicada' };
    if (floor <= maxN) return { score: 5, reason: `Planta ${floor}ª (máx. ${maxN}ª sin ascensor)` };
    return { reject: true, reason: 'Planta demasiado alta sin ascensor' };
  },

  inmuebleTieneBalconTerraza(inmueble) {
    if (!inmueble) return false;
    if (inmueble.balcon || inmueble.terraza) return true;
    const m2t = Number(inmueble.m2_terraza);
    return Number.isFinite(m2t) && m2t > 0;
  },

  inmuebleEsExterior(inmueble) {
    const blob = this.normalize([inmueble?.orientacion, inmueble?.titulo, inmueble?.descripcion].filter(Boolean).join(' '));
    if (!blob) return null;
    if (/\binterior\b|patio de manzana|entre medianeras|\bmanzana\b/.test(blob)) return false;
    if (/\bexterior\b|fachada|\bcalle\b|\bsur\b|\bnorte\b|\beste\b|\boeste\b/.test(blob)) return true;
    return null;
  },

  inmuebleM2(inmueble) {
    const u = Number(inmueble?.m2_utiles);
    if (Number.isFinite(u) && u > 0) return u;
    const c = Number(inmueble?.m2_construidos);
    return Number.isFinite(c) && c > 0 ? c : null;
  },

  scoreZona(zonaBuscada, barrio, municipio) {
    if (!zonaBuscada || !String(zonaBuscada).trim()) return 15;
    if (!this.zonaCoincide(zonaBuscada, barrio, municipio)) return -999;
    const terms = this.expandZonaTerms(zonaBuscada);
    const hay = this.normalize(`${barrio || ''} ${municipio || ''}`);
    const exact = terms.some((t) => t.length >= 4 && (hay === t || hay.includes(` ${t}`) || hay.startsWith(`${t} `)));
    return exact ? 25 : 18;
  },

  scoreCompradorInmueble(comprador, inmueble) {
    const reasons = [];
    if (!comprador || !inmueble) return { match: false, score: 0, reasons: ['Datos incompletos'] };
    if (comprador.activo === false) return { match: false, score: 0, reasons: ['Comprador inactivo'] };

    const estado = inmueble.estado || 'disponible';
    if (!['disponible', 'reservado'].includes(estado)) {
      return { match: false, score: 0, reasons: ['Inmueble no disponible'] };
    }

    let score = 0;

    const precio = Number(inmueble.precio);
    const band = this.presupuestoEnRango(comprador, precio);
    if (!band.ok) {
      return { match: false, score: 0, reasons: [band.reason] };
    }
    const sp = this.scorePresupuesto(comprador.presupuesto_max, inmueble.precio);
    if (sp === -999) return { match: false, score: 0, reasons: ['Fuera de presupuesto'] };
    score += sp;
    if (sp >= 25) reasons.push('Dentro de presupuesto');
    else if (sp >= 10) reasons.push('Ligeramente por encima del presupuesto');

    const sz = this.scoreZona(comprador.zona_buscada, inmueble.barrio, inmueble.municipio);
    if (sz === -999) return { match: false, score: 0, reasons: ['Zona no coincide'] };
    score += sz;
    if (sz >= 20) reasons.push('Zona buscada');

    if (comprador.habitaciones_min != null) {
      const hab = Number(inmueble.habitaciones);
      const min = Number(comprador.habitaciones_min);
      if (!hab || hab < min) return { match: false, score: 0, reasons: ['Menos habitaciones de las requeridas'] };
      score += hab >= min + 1 ? 15 : 10;
      reasons.push(`${hab} habitaciones`);
    } else {
      score += 5;
    }

    const sa = this.scoreAscensorPlanta(comprador, inmueble);
    if (sa.reject) return { match: false, score: 0, reasons: [sa.reason] };
    score += sa.score;
    if (sa.reason) reasons.push(sa.reason);

    if (comprador.banos_min != null && comprador.banos_min !== '') {
      const minB = Number(comprador.banos_min);
      const banos = Number(inmueble.banos);
      if (!Number.isFinite(minB) || minB < 1) { /* skip */ }
      else if (!banos || banos < minB) {
        return { match: false, score: 0, reasons: [`Menos de ${minB} baño${minB === 1 ? '' : 's'}`] };
      } else {
        score += banos >= minB + 1 ? 10 : 7;
        reasons.push(`${banos} baños`);
      }
    }

    if (comprador.m2_min != null && comprador.m2_min !== '') {
      const minM2 = Number(comprador.m2_min);
      const m2 = this.inmuebleM2(inmueble);
      if (Number.isFinite(minM2) && minM2 > 0) {
        if (!m2 || m2 < minM2) {
          return { match: false, score: 0, reasons: [`Menos de ${minM2} m²`] };
        }
        score += m2 >= minM2 + 15 ? 12 : 8;
        reasons.push(`${m2} m²`);
      }
    } else if (inmueble.m2_utiles != null && Number(inmueble.m2_utiles) >= 70) {
      score += 5;
    }

    if (comprador.balcon_terraza_indispensable) {
      if (!this.inmuebleTieneBalconTerraza(inmueble)) {
        return { match: false, score: 0, reasons: ['Sin balcón ni terraza'] };
      }
      score += 8;
      reasons.push('Con balcón/terraza');
    }

    if (comprador.exterior_indispensable) {
      const ext = this.inmuebleEsExterior(inmueble);
      if (ext === false) return { match: false, score: 0, reasons: ['Orientación interior'] };
      if (ext === true) {
        score += 8;
        reasons.push('Exterior');
      } else if (this.inmuebleTieneBalconTerraza(inmueble)) {
        score += 4;
        reasons.push('Probable exterior (balcón/terraza)');
      }
    }

    if (!this.tipoCoincide(comprador.tipo_inmueble, inmueble.tipo)) {
      return { match: false, score: 0, reasons: ['Tipo de inmueble distinto'] };
    }
    if (comprador.tipo_inmueble) {
      score += 7;
      reasons.push('Tipo compatible');
    }

    score = Math.min(100, Math.max(0, score));
    const minScore = 45;
    return { match: score >= minScore, score, reasons, label: this.scoreLabel(score) };
  },

  scoreLabel(score) {
    if (score >= 85) return 'Excelente';
    if (score >= 70) return 'Muy bueno';
    if (score >= 55) return 'Bueno';
    return 'Compatible';
  },

  matchCompradorInmueble(comprador, inmueble) {
    return this.scoreCompradorInmueble(comprador, inmueble).match;
  },

  rankMatches(comprador, inmuebles, opts = {}) {
    const limit = opts.limit ?? 12;
    const minScore = opts.minScore ?? 45;
    return (inmuebles || [])
      .map((inmueble) => ({ inmueble, ...this.scoreCompradorInmueble(comprador, inmueble) }))
      .filter((r) => r.match && r.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  },

  filterMatches(comprador, inmuebles) {
    return this.rankMatches(comprador, inmuebles).map((r) => r.inmueble);
  },
};
