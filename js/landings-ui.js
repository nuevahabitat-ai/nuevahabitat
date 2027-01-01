/** UI compartida de landings SEO — footer e interlinking desde landings.js */
(function () {
  function footerLabel(cfg) {
    if (cfg.footerLabel) return cfg.footerLabel;
    if (cfg.cluster === 'comprador' || cfg.audience === 'comprador') {
      if (cfg.barrio === 'Eixample') return 'Comprar en el Eixample';
      if (cfg.barrio) return 'Comprar en ' + cfg.barrio;
    }
    if (cfg.barrio === 'Eixample') return 'Vender en el Eixample';
    if (cfg.barrio) return 'Vender en ' + cfg.barrio;
    return cfg.slug;
  }

  function landingOrder() {
    if (Array.isArray(window.NH_LANDING_ORDER) && window.NH_LANDING_ORDER.length) {
      return window.NH_LANDING_ORDER.filter(function (slug) {
        return window.NH_LANDINGS && window.NH_LANDINGS[slug];
      });
    }
    return window.NH_LANDING_SLUGS || Object.keys(window.NH_LANDINGS || {});
  }

  /** URLs prioritarias GSC «rastreada sin indexar» — aparecen primero en hubs */
  var NH_GUIAS_GSC_PRIORITY = [
    'vender-como-particular-barcelona',
    'vender-piso-rapido-barcelona',
    'nuevahabitat-vs-agencia-tradicional-barcelona',
    'nuevahabitat-vs-fotocasa-particular',
    'vender-por-tu-cuenta-vs-nuevahabitat-barcelona',
    'inmobiliaria-precio-fijo-gracia-barcelona',
    'venta-piso-economica-poblenou-barcelona',
  ];
  var NH_COMPRADOR_GSC_PRIORITY = [
    'comprar-piso-barcelona',
    'comprar-piso-les-corts-barcelona',
    'comprar-piso-diagonal-mar-barcelona',
    'comprar-piso-sant-marti-barcelona',
    'comprar-piso-nou-barris-barcelona',
    'comprar-piso-esplugues-barcelona',
    'comprar-piso-sant-antoni-barcelona',
  ];

  function sortSlugsPriority(slugs, priorityList) {
    var rank = {};
    priorityList.forEach(function (s, i) {
      rank[s] = i;
    });
    return slugs.slice().sort(function (a, b) {
      var ia = rank[a] !== undefined ? rank[a] : 9999;
      var ib = rank[b] !== undefined ? rank[b] : 9999;
      if (ia !== ib) return ia - ib;
      return a.localeCompare(b);
    });
  }

  function linkItem(href, label) {
    return '<li><a href="' + href + '">' + label + '</a></li>';
  }

  function linkList(items) {
    if (!items.length) return '';
    return '<ul>' + items.join('') + '</ul>';
  }

  function cardImage(cfg) {
    if (cfg.cardImage) return cfg.cardImage;
    if (cfg.cluster === 'comprador') return cfg.cardImage || 'imagenes/familia2.jpg';
    if (cfg.cluster === 'barrio') return 'imagenes/barcelona2.jpg';
    if (cfg.cluster === 'comparativa') return 'imagenes/inmobiliario1.jpg';
    if (cfg.cluster === 'situacion') return 'imagenes/interior2.jpg';
    return 'imagenes/interior11.jpg';
  }

  function landingCard(slug, cfg, opts) {
    opts = opts || {};
    var badge = cfg.badge || (cfg.cluster === 'comparativa' ? 'Comparativa' : cfg.cluster === 'intencion' ? 'Guía' : cfg.cluster === 'comprador' ? (cfg.barrio || 'Comprador') : cfg.cluster === 'barrio' ? cfg.barrio : 'Situación');
    var title = footerLabel(cfg);
    var teaser = cfg.cardTeaser || (cfg.zonas || []).slice(0, 3).join(', ') || '';
    var img = cardImage(cfg);
    var alt = title + ' · NuevaHabitat Barcelona';
    var cta = opts.cta || 'Ver guía →';

    return (
      '<a href="/' + slug + '" class="nh-landing-card">' +
      '<div class="nh-landing-card-media"><img src="' + img + '" alt="' + alt + '" loading="lazy" decoding="async"/></div>' +
      '<div class="nh-landing-card-body">' +
      '<span class="nh-landing-card-badge">' + badge + '</span>' +
      '<h3 class="nh-landing-card-title">' + title + '</h3>' +
      (teaser ? '<p class="nh-landing-card-teaser">' + teaser + '</p>' : '') +
      '<span class="nh-landing-card-cta">' + cta + '</span>' +
      '</div></a>'
    );
  }

  function renderFooterLinks(container) {
    if (!container || !window.NH_LANDINGS) return;

    var extraLinks = {
      comprar: linkItem('/comprar', 'Comprar'),
      hipotecas: linkItem('/hipotecas', 'Hipotecas'),
      inmuebles: linkItem('/inmuebles', 'Inmuebles'),
    };

    var hub = [linkItem('/vender', 'Vender')];
    var extra = (container.getAttribute('data-nh-footer-extra') || '').split(',').map(function (s) {
      return s.trim();
    }).filter(Boolean);
    extra.forEach(function (key) {
      if (extraLinks[key]) hub.push(extraLinks[key]);
    });

    var clusters = window.NH_LANDING_CLUSTERS || {};
    var barrioSlugs = (clusters.barrio && clusters.barrio.slugs) || landingOrder().filter(function (slug) {
      return window.NH_LANDINGS[slug] && window.NH_LANDINGS[slug].cluster === 'barrio';
    });
    var compradorSlugs = (clusters.comprador && clusters.comprador.slugs) || landingOrder().filter(function (slug) {
      return window.NH_LANDINGS[slug] && window.NH_LANDINGS[slug].cluster === 'comprador';
    });
    var guiaSlugs = []
      .concat((clusters.situacion && clusters.situacion.slugs) || [])
      .concat((clusters.intencion && clusters.intencion.slugs) || [])
      .concat((clusters.comparativa && clusters.comparativa.slugs) || []);

    if (!guiaSlugs.length) {
      landingOrder().forEach(function (slug) {
        var cfg = window.NH_LANDINGS[slug];
        if (cfg && (cfg.cluster === 'situacion' || cfg.cluster === 'intencion' || cfg.cluster === 'comparativa')) guiaSlugs.push(slug);
      });
    }

    var barrioLinks = barrioSlugs.map(function (slug) {
      var cfg = window.NH_LANDINGS[slug];
      if (!cfg) return '';
      return linkItem('/' + slug, footerLabel(cfg));
    }).filter(Boolean);

    var guiaLinks = guiaSlugs.map(function (slug) {
      var cfg = window.NH_LANDINGS[slug];
      if (!cfg) return '';
      return linkItem('/' + slug, footerLabel(cfg));
    }).filter(Boolean);

    var compradorLinks = compradorSlugs.map(function (slug) {
      var cfg = window.NH_LANDINGS[slug];
      if (!cfg) return '';
      return linkItem('/' + slug, footerLabel(cfg));
    }).filter(Boolean);

    // Un único flujo continuo (sin partir "a mano" en columnas): el CSS
    // multi-columna reparte automáticamente el alto entre las 3 columnas,
    // así el footer queda siempre equilibrado sin importar cuántas landings
    // por barrio o guías se añadan en el futuro.
    var groups = [
      { label: hub.length > 1 ? 'General' : '', items: hub },
      { label: 'Por barrio', items: barrioLinks },
      { label: 'Guías vendedor', items: guiaLinks },
      { label: 'Comprar', items: compradorLinks },
    ].filter(function (g) {
      return g.items.length;
    });

    container.innerHTML =
      '<div class="nh-footer-links-grid">' +
      groups.map(function (g) {
        return (
          '<div class="nh-footer-group">' +
          (g.label ? '<span class="nh-footer-group-label">' + g.label + '</span>' : '') +
          linkList(g.items) +
          '</div>'
        );
      }).join('') +
      '</div>';

    var colWrap = container.closest('.footer-col');
    if (colWrap) colWrap.classList.add('footer-col--servicios');
  }

  function renderZonaLocal(container) {
    if (!container || !window.NH_LANDINGS) return;

    var barrioSlugs = (window.NH_LANDING_CLUSTERS && window.NH_LANDING_CLUSTERS.barrio && window.NH_LANDING_CLUSTERS.barrio.slugs) || landingOrder().filter(function (s) {
      return window.NH_LANDINGS[s] && window.NH_LANDINGS[s].cluster === 'barrio';
    });

    var cards = barrioSlugs.map(function (slug) {
      var cfg = window.NH_LANDINGS[slug];
      if (!cfg) return '';
      return landingCard(slug, cfg, { cta: 'Vender en ' + cfg.barrio + ' →' });
    }).join('');

    container.innerHTML = cards;
    container.classList.add('visible');
    if (window.nhObserveFadeUps) window.nhObserveFadeUps(container.parentElement || container);
  }

  function renderCompradorZona(container) {
    if (!container || !window.NH_LANDINGS) return;

    var slugs = (window.NH_LANDING_CLUSTERS && window.NH_LANDING_CLUSTERS.comprador && window.NH_LANDING_CLUSTERS.comprador.slugs) || landingOrder().filter(function (s) {
      return window.NH_LANDINGS[s] && window.NH_LANDINGS[s].cluster === 'comprador';
    });
    slugs = sortSlugsPriority(slugs, NH_COMPRADOR_GSC_PRIORITY);

    var cards = slugs.map(function (slug) {
      var cfg = window.NH_LANDINGS[slug];
      if (!cfg) return '';
      var cta = cfg.barrio ? 'Comprar en ' + cfg.barrio + ' →' : 'Ver guía →';
      return landingCard(slug, cfg, { cta: cta });
    }).join('');

    container.innerHTML = cards;
    container.classList.add('visible');
    if (window.nhObserveFadeUps) window.nhObserveFadeUps(container.parentElement || container);
  }

  function renderGuiasVendedor(container) {
    if (!container || !window.NH_LANDINGS) return;

    var clusters = window.NH_LANDING_CLUSTERS || {};
    var guiaSlugs = []
      .concat((clusters.comparativa && clusters.comparativa.slugs) || [])
      .concat((clusters.intencion && clusters.intencion.slugs) || [])
      .concat((clusters.situacion && clusters.situacion.slugs) || []);

    if (!guiaSlugs.length) {
      landingOrder().forEach(function (slug) {
        var cfg = window.NH_LANDINGS[slug];
        if (cfg && (cfg.cluster === 'situacion' || cfg.cluster === 'intencion' || cfg.cluster === 'comparativa')) guiaSlugs.push(slug);
      });
    }
    guiaSlugs = sortSlugsPriority(guiaSlugs, NH_GUIAS_GSC_PRIORITY);

    var cards = guiaSlugs.map(function (slug) {
      var cfg = window.NH_LANDINGS[slug];
      if (!cfg) return '';
      return landingCard(slug, cfg);
    }).join('');

    container.innerHTML = cards;
    container.classList.add('visible');
    if (window.nhObserveFadeUps) window.nhObserveFadeUps(container.parentElement || container);
  }

  function applyTestimonialsVisibility() {
    /* Las landings generadas incluyen testimonios en HTML; no eliminar en cliente. */
  }

  function init() {
    document.querySelectorAll('[data-nh-landing-footer]').forEach(renderFooterLinks);
    document.querySelectorAll('[data-nh-zona-local]').forEach(renderZonaLocal);
    document.querySelectorAll('[data-nh-guias-vendedor]').forEach(renderGuiasVendedor);
    document.querySelectorAll('[data-nh-comprador-zona]').forEach(renderCompradorZona);
    applyTestimonialsVisibility();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
