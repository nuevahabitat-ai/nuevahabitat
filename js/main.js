/* ============================================================
   NUEVAHABITAT — JavaScript Principal
   ============================================================ */

/* ── Toast (páginas sin supabase.js) ─────────────────────── */
(function () {
  if (window.nhToast) return;
  window.nhToast = function (msg, type = 'error', ms = 4500) {
    let root = document.getElementById('nh-toast-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'nh-toast-root';
      root.style.cssText = 'position:fixed;bottom:calc(70px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:9999;display:flex;flex-direction:column;gap:.5rem;max-width:min(420px,92vw);pointer-events:none';
      document.body.appendChild(root);
    }
    const el = document.createElement('div');
    const bg = type === 'success' ? '#166534' : type === 'info' ? '#1e40af' : '#b91c1c';
    el.style.cssText = `background:${bg};color:#fff;padding:.85rem 1.1rem;border-radius:8px;font-size:.875rem;line-height:1.45;box-shadow:0 8px 24px rgba(0,0,0,.2);pointer-events:auto;animation:nhToastIn .25s ease`;
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 300); }, ms);
  };
  if (!document.getElementById('nh-toast-style')) {
    const s = document.createElement('style');
    s.id = 'nh-toast-style';
    s.textContent = '@keyframes nhToastIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}';
    document.head.appendChild(s);
  }
})();

/* ── Navbar: transparente → sólido al hacer scroll ────────── */
(function () {
  const navbar = document.getElementById('navbar');
  if (!navbar) return;

  const onScroll = () => {
    navbar.classList.toggle('scrolled', window.scrollY > 60);
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();


/* ── Nav: Empezar ahora + teléfonos (vertical, a la derecha) ─── */
(function () {
  const NH_START_MENU_V = '4';
  const NH_START_MENU_HTML = `
        <a href="/registro?tipo=vender" role="menuitem"><strong>Vender mi vivienda</strong><span>Precio fijo · cobro en escritura</span></a>
        <a href="/registro?tipo=comprar" role="menuitem"><strong>Comprar vivienda</strong><span>Compradores cualificados y asesoría</span></a>
        <a href="/acceso-alquileres" role="menuitem"><strong>Administración de alquileres</strong><span>Entrar o registrarse · panel propietario</span></a>
        <a href="/acceso-alquiler-integral" role="menuitem"><strong>Alquiler integral</strong><span>599 € IVA incl. · panel propietario · acceso</span></a>
      `;

  function syncStartMenu(wrap) {
    const menu = wrap.querySelector('.nav-start-menu');
    if (!menu) return;
    const badAlq = menu.querySelector('a[href="/registro?tipo=alquiler"]');
    const okAlq = menu.querySelector('a[href="/acceso-alquileres"]');
    if (menu.dataset.nhMenuV !== NH_START_MENU_V || (badAlq || !okAlq)) {
      menu.innerHTML = NH_START_MENU_HTML;
      menu.dataset.nhMenuV = NH_START_MENU_V;
    }
  }
  document.querySelectorAll('.nav-actions .nav-tels').forEach((span) => {
    if (span.dataset.nhTelsClean) return;
    const links = [...span.querySelectorAll('a')];
    if (links.length) {
      span.textContent = '';
      links.forEach((a) => span.appendChild(a));
    }
    span.dataset.nhTelsClean = '1';
  });

  document.querySelectorAll('.nav-actions').forEach((actions) => {
    const tels = actions.querySelector('.nav-tels');
    const cta = actions.querySelector('.nav-cta');
    if (!cta) return;

    let cluster = actions.querySelector('.nav-cta-cluster');
    if (!cluster) {
      cluster = document.createElement('div');
      cluster.className = 'nav-cta-cluster';
      const burger = actions.querySelector('.nav-hamburger');
      actions.insertBefore(cluster, burger || null);
    }

    let wrap = cta.closest('.nav-start-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'nav-start-wrap';
      cta.parentNode.insertBefore(wrap, cta);
      wrap.appendChild(cta);

      if (!cta.getAttribute('href')) cta.setAttribute('href', '/registro');
      cta.setAttribute('aria-haspopup', 'true');
      cta.setAttribute('aria-expanded', 'false');

      const menu = document.createElement('div');
      menu.className = 'nav-start-menu';
      menu.setAttribute('role', 'menu');
      menu.innerHTML = NH_START_MENU_HTML;
      menu.dataset.nhMenuV = NH_START_MENU_V;
      wrap.appendChild(menu);

      const close = () => {
        wrap.classList.remove('open');
        cta.setAttribute('aria-expanded', 'false');
      };

      cta.addEventListener('click', (e) => {
        if (wrap.classList.contains('open')) return;
        e.preventDefault();
        wrap.classList.add('open');
        cta.setAttribute('aria-expanded', 'true');
      });

      document.addEventListener('click', (e) => {
        if (!wrap.contains(e.target)) close();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') close();
      });
    } else {
      syncStartMenu(wrap);
    }

    if (tels) cluster.append(wrap, tels);
    else cluster.append(wrap);
  });

  function mountAlquileresNav(ul) {
    ul.querySelectorAll('li').forEach((li) => {
      if (li.classList.contains('nav-alquileres-wrap')) return;
      const a = li.querySelector('a[href="/administracion-alquileres"], a[href="/alquiler-integral"]');
      if (a) li.remove();
    });

    let wrapLi = ul.querySelector('.nav-alquileres-wrap');
    if (!wrapLi) {
      const blogLi = [...ul.querySelectorAll('li')].find((li) => li.querySelector('a[href="/blog"]'));
      wrapLi = document.createElement('li');
      wrapLi.className = 'nav-link-dropdown nav-alquileres-wrap';
      wrapLi.innerHTML = `
        <button type="button" class="nav-dropdown-trigger" aria-haspopup="true" aria-expanded="false">Alquileres</button>
        <div class="nav-dropdown-menu" role="menu">
          <a href="/acceso-alquileres" role="menuitem">Acceso panel propietario</a>
          <a href="/administracion-alquileres" role="menuitem">Administración de alquileres · 59 €/mes</a>
          <a href="/alquiler-integral" role="menuitem">Alquiler integral · 599 €</a>
          <a href="/#planes-alquiler" role="menuitem">Ver sección alquileres (home)</a>
        </div>
      `;
      if (blogLi) blogLi.after(wrapLi);
      else ul.appendChild(wrapLi);
    } else {
      const menu = wrapLi.querySelector('.nav-dropdown-menu');
      if (menu && !menu.querySelector('a[href="/acceso-alquileres"]')) {
        menu.insertAdjacentHTML(
          'afterbegin',
          '<a href="/acceso-alquileres" role="menuitem">Acceso panel propietario</a>'
        );
      }
      if (menu) {
        menu.querySelectorAll('a[href="/patrimonial"]').forEach((a) => a.remove());
      }
    }

    bindNavDropdown(wrapLi, 'nhAlqBound');
    return wrapLi;
  }

  function bindNavDropdown(wrapLi, datasetKey) {
    if (!wrapLi || wrapLi.dataset[datasetKey]) return;
    const trigger = wrapLi.querySelector('.nav-dropdown-trigger');
    if (!trigger) return;
    const close = () => {
      wrapLi.classList.remove('open');
      trigger.setAttribute('aria-expanded', 'false');
    };
    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      const open = wrapLi.classList.toggle('open');
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', (e) => {
      if (!wrapLi.contains(e.target)) close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
    });
    wrapLi.dataset[datasetKey] = '1';
  }

  function mountVenderNav(ul) {
    if (ul.querySelector('.nav-vender-wrap')) {
      bindNavDropdown(ul.querySelector('.nav-vender-wrap'), 'nhVendBound');
      return ul.querySelector('.nav-vender-wrap');
    }

    ul.querySelectorAll('li').forEach((li) => {
      if (li.classList.contains('nav-vender-wrap')) return;
      const a = li.querySelector(':scope > a[href="/vender"]');
      if (!a) return;
      const label = (a.textContent || '').trim();
      if (/^vender$/i.test(label) || label === 'Vender mi vivienda') li.remove();
    });

    let wrapLi = ul.querySelector('.nav-vender-wrap');
    if (wrapLi) {
      bindNavDropdown(wrapLi, 'nhVendBound');
      return wrapLi;
    }

    const compradorLi = [...ul.querySelectorAll('li')].find((li) => li.querySelector('a[href="/comprar"]'));
    wrapLi = document.createElement('li');
    wrapLi.className = 'nav-link-dropdown nav-vender-wrap';
    wrapLi.innerHTML = `
      <button type="button" class="nav-dropdown-trigger" aria-haspopup="true" aria-expanded="false">Vender</button>
      <div class="nav-dropdown-menu" role="menu">
        <a href="/vender" role="menuitem">Información general</a>
        <a href="/venta-clasica-barcelona" role="menuitem">Venta clásica · 3.500 € + IVA</a>
        <a href="/venta-digital" role="menuitem">Venta 100 % digital · ciudades</a>
        <a href="/venta-digital-barcelona" role="menuitem">Digital · Barcelona</a>
        <a href="/venta-digital-madrid" role="menuitem">Digital · Madrid</a>
        <a href="/venta-comercial-barcelona" role="menuitem">Digital + comercial · 2.500 € + IVA</a>
        <a href="/#planes-venta" role="menuitem">Comparar los 3 planes</a>
      </div>
    `;
    if (compradorLi) compradorLi.before(wrapLi);
    else ul.prepend(wrapLi);

    bindNavDropdown(wrapLi, 'nhVendBound');
    return wrapLi;
  }

  function mountPatrimonialNav(ul) {
    ul.querySelectorAll('.nav-dropdown-menu a[href="/patrimonial"]').forEach((a) => a.remove());

    const hasTopLevel = [...ul.children].some((li) => {
      if (!li.matches('li')) return false;
      if (li.classList.contains('nav-alquileres-wrap') || li.classList.contains('nav-vender-wrap')) return false;
      const a = li.querySelector(':scope > a[href="/patrimonial"]');
      return Boolean(a);
    });
    if (hasTopLevel) return;

    const hipotecasLi = [...ul.querySelectorAll('li')].find((li) => li.querySelector(':scope > a[href="/hipotecas"]'));
    const nosotrosLi = [...ul.querySelectorAll('li')].find((li) => li.querySelector(':scope > a[href="/nosotros"]'));
    const li = document.createElement('li');
    li.className = 'nav-patrimonial-wrap';
    li.innerHTML = '<a href="/patrimonial">Patrimonial</a>';
    if (hipotecasLi) hipotecasLi.after(li);
    else if (nosotrosLi) nosotrosLi.before(li);
    else ul.appendChild(li);
  }

  document.querySelectorAll('.nav-links').forEach(mountAlquileresNav);
  document.querySelectorAll('.nav-links').forEach(mountVenderNav);
  document.querySelectorAll('.nav-links').forEach(mountPatrimonialNav);

  const path = window.location.pathname.replace(/\/$/, '') || '/';
  if (
    path === '/administracion-alquileres' ||
    path === '/alquiler-integral' ||
    path.startsWith('/administracion-alquileres-') ||
    path.startsWith('/alquiler-integral-')
  ) {
    document.querySelectorAll('.nav-alquileres-wrap').forEach((li) => li.classList.add('is-active'));
  }

  if (
    path === '/vender' ||
    path === '/venta-clasica-barcelona' ||
    path === '/venta-digital' ||
    path === '/venta-digital-barcelona' ||
    path === '/venta-digital-madrid' ||
    path === '/venta-digital-valencia' ||
    path === '/venta-digital-sevilla' ||
    path === '/venta-comercial-barcelona'
  ) {
    document.querySelectorAll('.nav-vender-wrap').forEach((li) => li.classList.add('is-active'));
  }

  if (path === '/patrimonial') {
    document.querySelectorAll('.nav-patrimonial-wrap > a[href="/patrimonial"], .nav-links > li > a[href="/patrimonial"]').forEach((a) => {
      if (a.closest('.nav-dropdown-menu')) return;
      a.style.color = 'var(--oro)';
    });
    document.querySelectorAll('.nav-patrimonial-wrap').forEach((li) => li.classList.add('is-active'));
  }

  const mobileNav = document.getElementById('mobileNav');
  if (mobileNav) {
    const vendMain = mobileNav.querySelector('a[href="/vender"]');
    if (!mobileNav.querySelector('a[href="/patrimonial"]')) {
      const nosLink = mobileNav.querySelector('a[href="/nosotros"]');
      const patLink = document.createElement('a');
      patLink.href = '/patrimonial';
      patLink.textContent = 'Patrimonial';
      if (nosLink) mobileNav.insertBefore(patLink, nosLink);
      else mobileNav.appendChild(patLink);
    }

    if (vendMain && vendMain.textContent.trim() === 'Vender' && !mobileNav.querySelector('[data-nh-vend-mobile]')) {
      vendMain.remove();
      const comprarLink = mobileNav.querySelector('a[href="/comprar"]');
      const vendLinks = [
        { href: '/vender', id: 'hub', label: 'Vender · Información general' },
        { href: '/venta-clasica-barcelona', id: 'clasica', label: 'Vender · Venta clásica' },
        { href: '/venta-digital', id: 'digital', label: 'Vender · 100 % digital (ciudades)' },
        { href: '/venta-digital-barcelona', id: 'digital-bcn', label: 'Vender · Digital Barcelona' },
        { href: '/venta-digital-madrid', id: 'digital-mad', label: 'Vender · Digital Madrid' },
        { href: '/venta-comercial-barcelona', id: 'comercial', label: 'Vender · Digital + comercial' },
        { href: '/#planes-venta', id: 'compare', label: 'Vender · Comparar planes' },
      ];
      let insertBefore = comprarLink;
      vendLinks.forEach((item) => {
        const link = document.createElement('a');
        link.href = item.href;
        link.dataset.nhVendMobile = item.id;
        link.textContent = item.label;
        if (insertBefore) mobileNav.insertBefore(link, insertBefore);
        else mobileNav.appendChild(link);
      });
    }

    mobileNav.querySelectorAll('a[href="/administracion-alquileres"]').forEach((a) => {
      if (a.dataset.nhAlqMobile) return;
      if (a.textContent.trim() === 'Administración de alquileres') a.remove();
    });
    if (!mobileNav.querySelector('a[data-nh-alq-mobile="admin"]')) {
      const blogLink = mobileNav.querySelector('a[href="/blog"]');
      const link = document.createElement('a');
      link.href = '/administracion-alquileres';
      link.dataset.nhAlqMobile = 'admin';
      link.textContent = 'Alquileres · Administración de alquileres';
      if (blogLink) blogLink.after(link);
      else mobileNav.appendChild(link);
    }
    if (!mobileNav.querySelector('a[data-nh-alq-mobile="integral"]')) {
      const adminLink = mobileNav.querySelector('a[data-nh-alq-mobile="admin"]');
      const link = document.createElement('a');
      link.href = '/alquiler-integral';
      link.dataset.nhAlqMobile = 'integral';
      link.textContent = 'Alquileres · Alquiler integral';
      if (adminLink) adminLink.after(link);
      else mobileNav.appendChild(link);
    }
  }
})();


/* ── Menú móvil (landings sin hamburger: clonar .nav-links) ─── */
function ensureServiceMobileNav() {
  const navbar = document.getElementById('navbar');
  if (!navbar || document.getElementById('menuBtn')) return;

  const navLinks = navbar.querySelector('.nav-links');
  const actions = navbar.querySelector('.nav-actions');
  if (!navLinks || !actions) return;

  const burger = document.createElement('button');
  burger.type = 'button';
  burger.className = 'nav-hamburger';
  burger.id = 'menuBtn';
  burger.setAttribute('aria-label', 'Menú');
  burger.innerHTML = '<span></span><span></span><span></span>';
  actions.appendChild(burger);

  const mobile = document.createElement('nav');
  mobile.className = 'mobile-nav';
  mobile.id = 'mobileNav';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'mobile-nav-close';
  closeBtn.id = 'menuClose';
  closeBtn.textContent = '✕';
  mobile.appendChild(closeBtn);

  navLinks.querySelectorAll('a').forEach((a) => {
    const link = document.createElement('a');
    link.href = a.getAttribute('href') || '/';
    link.textContent = a.textContent.trim();
    if (a.getAttribute('aria-current') === 'page') link.style.color = 'var(--oro)';
    mobile.appendChild(link);
  });

  const cta = actions.querySelector('.nav-cta');
  const ctaLink = document.createElement('a');
  ctaLink.href = cta?.getAttribute('href') || '/registro';
  ctaLink.style.color = 'var(--oro)';
  ctaLink.textContent = `${(cta?.textContent || 'Contratar').trim()} →`;
  mobile.appendChild(ctaLink);

  if (!mobile.querySelector('a[href="/"]')) {
    const home = document.createElement('a');
    home.href = '/';
    home.textContent = 'Inicio';
    mobile.insertBefore(home, mobile.children[1] || null);
  }

  navbar.insertAdjacentElement('afterend', mobile);
}

(function () {
  ensureServiceMobileNav();

  const menuBtn   = document.getElementById('menuBtn');
  const menuClose = document.getElementById('menuClose');
  const mobileNav = document.getElementById('mobileNav');
  if (!menuBtn || !mobileNav) return;

  menuBtn.addEventListener('click', () => mobileNav.classList.add('open'));
  menuClose && menuClose.addEventListener('click', () => mobileNav.classList.remove('open'));

  mobileNav.querySelectorAll('a').forEach(a =>
    a.addEventListener('click', () => mobileNav.classList.remove('open'))
  );
})();


/* ── FAQ acordeón ──────────────────────────────────────────── */
(function () {
  const FAQ_ICON = '<svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>';

  function initFaq() {
    document.querySelectorAll('.faq-q').forEach(btn => {
      if (!btn.querySelector('svg')) btn.insertAdjacentHTML('beforeend', FAQ_ICON);
    });
  }

  document.addEventListener('click', e => {
    const btn = e.target.closest('.faq-q');
    if (!btn) return;
    e.preventDefault();
    const item = btn.closest('.faq-item');
    if (!item) return;
    const list = item.closest('.faq-list');
    const wasOpen = item.classList.contains('open');
    list?.querySelectorAll('.faq-item.open').forEach(i => {
      if (i !== item) i.classList.remove('open');
    });
    item.classList.toggle('open', !wasOpen);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initFaq);
  } else {
    initFaq();
  }
})();


/* ── Hero Slider ───────────────────────────────────────────── */
(function () {
  const slides = document.querySelectorAll('.hero-slide');
  const dots   = document.querySelectorAll('.hero-dot');
  if (!slides.length) return;

  let current = 0;
  let timer;

  function goTo(idx) {
    slides[current].classList.remove('active');
    dots[current]  && dots[current].classList.remove('active');
    current = (idx + slides.length) % slides.length;
    slides[current].classList.add('active');
    dots[current]  && dots[current].classList.add('active');
  }

  function next() { goTo(current + 1); }

  function start() {
    clearInterval(timer);
    timer = setInterval(next, 5500);
  }

  dots.forEach(dot => {
    dot.addEventListener('click', () => {
      goTo(Number(dot.dataset.idx));
      start();
    });
  });

  start();
})();


/* ── Toggle Vender / Comprar en el buscador ────────────────── */
(function () {
  const btnVender  = document.getElementById('toggleVender');
  const btnComprar = document.getElementById('toggleComprar');
  const input      = document.getElementById('searchInput');
  if (!btnVender) return;

  let mode = 'vender';

  btnVender.addEventListener('click', () => {
    mode = 'vender';
    btnVender.classList.add('active');
    btnComprar.classList.remove('active');
    input && (input.placeholder = '¿Dónde está tu vivienda? Barrio, municipio...');
  });

  btnComprar.addEventListener('click', () => {
    mode = 'comprar';
    btnComprar.classList.add('active');
    btnVender.classList.remove('active');
    input && (input.placeholder = '¿Dónde buscas tu nuevo hogar? Barrio, municipio...');
  });

  window.handleSearch = function () {
    const q = input ? input.value.trim() : '';
    const url = mode === 'vender'
      ? `/vender${q ? '?zona=' + encodeURIComponent(q) : ''}`
      : `/comprar${q ? '?zona=' + encodeURIComponent(q) : ''}`;
    window.location.href = url;
  };

  input && input.addEventListener('keydown', e => {
    if (e.key === 'Enter') window.handleSearch();
  });
})();


/* ── Scroll Reveal (Intersection Observer) ─────────────────── */
(function () {
  let observer;
  let mobileFallbackTimer;

  function isMobileViewport() {
    return window.matchMedia('(max-width: 768px)').matches;
  }

  function revealInViewport(root) {
    const scope = root || document;
    scope.querySelectorAll('.fade-up:not(.visible)').forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight + 120 && rect.bottom > -80) {
        el.classList.add('visible');
      }
    });
  }

  function revealAllFadeUps() {
    document.querySelectorAll('.fade-up:not(.visible)').forEach((el) => {
      el.classList.add('visible');
    });
  }

  function createObserver() {
    if (!('IntersectionObserver' in window)) return null;
    return new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.01,
      rootMargin: isMobileViewport() ? '120px 0px 80px 0px' : '40px 0px 40px 0px',
    });
  }

  function observeAll(root) {
    revealInViewport(root);
    const els = (root || document).querySelectorAll('.fade-up:not(.visible)');
    if (!els.length) return;
    if (!observer) {
      observer = createObserver();
      if (!observer) {
        revealAllFadeUps();
        return;
      }
    }
    els.forEach((el) => observer.observe(el));

    if (isMobileViewport()) {
      clearTimeout(mobileFallbackTimer);
      mobileFallbackTimer = setTimeout(revealAllFadeUps, 1800);
    }
  }

  function boot() {
    observeAll();
    window.addEventListener('load', () => observeAll(), { once: true });
    window.addEventListener('pageshow', () => observeAll());
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.nhObserveFadeUps = observeAll;
  window.nhRevealFadeUps = revealAllFadeUps;
})();


/* ── Propiedad favorita toggle (solo tarjetas estáticas sin Supabase) ── */
(function () {
  document.querySelectorAll('.prop-favorite:not([data-fav-id])').forEach(btn => {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      const isActive = this.classList.toggle('active');
      this.style.color = isActive ? '#e84545' : '';
      const svg = this.querySelector('svg');
      if (svg) svg.style.fill = isActive ? '#e84545' : 'none';
    });
  });
})();


/* ── Smooth scroll para anclas internas ────────────────────── */
(function () {
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
      const target = document.querySelector(this.getAttribute('href'));
      if (target) {
        e.preventDefault();
        const offset = 80;
        const top = target.getBoundingClientRect().top + window.scrollY - offset;
        window.scrollTo({ top, behavior: 'smooth' });
      }
    });
  });
})();


/* ── Contador animado en estadísticas del hero ─────────────── */
(function () {
  function animateCount(el, target, suffix, duration) {
    const start = performance.now();
    const update = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = Math.round(eased * target);
      el.textContent = (suffix === '%' ? value : '+' + value) + suffix;
      if (progress < 1) requestAnimationFrame(update);
    };
    requestAnimationFrame(update);
  }

  const statsEl = document.querySelectorAll('.hero-stat-num');
  const data = [
    { target: 250, suffix: '' },
    { target: 97,  suffix: '%' },
    { target: 58,  suffix: ' días' },
  ];

  let animated = false;
  const observer = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting && !animated) {
      animated = true;
      statsEl.forEach((el, i) => {
        if (data[i]) animateCount(el, data[i].target, data[i].suffix, 1500);
      });
    }
  }, { threshold: 0.5 });

  const hero = document.getElementById('hero');
  if (hero) observer.observe(hero);
})();


/* ── Propiedades: mini slider (prev/next) ──────────────────── */
(function () {
  const grid  = document.getElementById('propGrid');
  const prev  = document.getElementById('propPrev');
  const next  = document.getElementById('propNext');
  if (!grid || !prev || !next) return;

  const cards = Array.from(grid.querySelectorAll('.prop-card'));
  let visible = getVisible();
  let page = 0;

  function getVisible() {
    return window.innerWidth < 768 ? 1 : window.innerWidth < 1024 ? 2 : 3;
  }

  function render() {
    visible = getVisible();
    const maxPage = Math.max(0, cards.length - visible);
    page = Math.min(page, maxPage);

    cards.forEach((card, i) => {
      const inView = i >= page && i < page + visible;
      card.style.display = inView ? '' : 'none';
    });

    prev.style.opacity = page === 0 ? '.35' : '1';
    prev.style.pointerEvents = page === 0 ? 'none' : '';
    next.style.opacity = page >= cards.length - visible ? '.35' : '1';
    next.style.pointerEvents = page >= cards.length - visible ? 'none' : '';
  }

  prev.addEventListener('click', () => { page = Math.max(0, page - 1); render(); });
  next.addEventListener('click', () => { page = Math.min(cards.length - visible, page + 1); render(); });
  window.addEventListener('resize', render);

  render();
})();


/* ── Parallax sutil en el hero ─────────────────────────────── */
(function () {
  const hero = document.getElementById('hero');
  if (!hero || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    const slides = hero.querySelectorAll('.hero-slide');
    slides.forEach(s => {
      s.style.transform = `scale(1.04) translateY(${y * 0.2}px)`;
    });
  }, { passive: true });
})();


/* ── Mobile Bottom Nav: auto-detectar tab activo ─────────── */
(function () {
  const tabs = document.querySelectorAll('.mbn-tab');
  if (!tabs.length) return;

  const path = window.location.pathname.toLowerCase();
  const file = (path.split('/').pop() || '').replace(/\.html$/, '');

  const map = {
    '': 'inicio',
    'index': 'inicio',
    'inmuebles': 'inmuebles',
    'inmueble-detalle': 'inmuebles',
    'vender': 'vender',
    'comprar': 'comprar',
    'login': 'cuenta',
    'registro': 'cuenta',
    'confirmar-cuenta': 'cuenta',
    'panel': 'cuenta',
  };

  // inmueble detail pages → inmuebles tab
  let active = map[file] || '';
  if (!active && file.startsWith('inmueble-')) active = 'inmuebles';

  tabs.forEach(tab => {
    if (tab.dataset.tab === active) tab.classList.add('active');
  });

  /* Feedback táctil en tap */
  tabs.forEach(tab => {
    tab.addEventListener('pointerdown', () => {
      tab.style.opacity = '.65';
    });
    tab.addEventListener('pointerup', () => {
      tab.style.opacity = '';
    });
    tab.addEventListener('pointerleave', () => {
      tab.style.opacity = '';
    });
  });
})();


/* ── Cookie Banner ──────────────────────────────────────────── */
(function () {
  const banner = document.getElementById('cookie-banner');
  if (!banner) return;

  if (!banner.querySelector('.cookie-banner-inner')) {
    const inner = document.createElement('div');
    inner.className = 'cookie-banner-inner';
    while (banner.firstChild) inner.appendChild(banner.firstChild);
    banner.appendChild(inner);
  }
  const inner = banner.querySelector('.cookie-banner-inner');
  if (!document.getElementById('cookie-close')) {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'cookie-close';
    closeBtn.className = 'cookie-btn-close';
    closeBtn.setAttribute('aria-label', 'Cerrar y usar solo cookies necesarias');
    closeBtn.innerHTML = '&times;';
    inner.insertBefore(closeBtn, inner.firstChild);
  }

  banner.setAttribute('role', 'dialog');
  banner.setAttribute('aria-label', 'Preferencias de cookies');
  banner.setAttribute('aria-live', 'polite');

  function dismissBanner(choice) {
    localStorage.setItem('nh_cookies', choice);
    banner.classList.add('hidden');
    banner.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('cookie-banner-open');
    if (choice === 'all') window.nhGrantAnalyticsConsent && window.nhGrantAnalyticsConsent();
  }

  if (localStorage.getItem('nh_cookies')) {
    banner.classList.add('hidden');
    banner.setAttribute('aria-hidden', 'true');
    return;
  }

  document.body.classList.add('cookie-banner-open');
  banner.setAttribute('aria-hidden', 'false');

  document.getElementById('cookie-accept')?.addEventListener('click', () => dismissBanner('all'));
  document.getElementById('cookie-reject')?.addEventListener('click', () => dismissBanner('necessary'));
  document.getElementById('cookie-close')?.addEventListener('click', () => dismissBanner('necessary'));
})();

window.nhCookiePrefs = function (mode) {
  localStorage.setItem('nh_cookies', mode === 'all' ? 'all' : 'necessary');
  const banner = document.getElementById('cookie-banner');
  if (banner) {
    banner.classList.add('hidden');
    banner.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('cookie-banner-open');
  }
  if (mode === 'all') window.nhGrantAnalyticsConsent && window.nhGrantAnalyticsConsent();
  nhToast(mode === 'all'
    ? 'Preferencias guardadas: aceptadas todas las cookies.'
    : 'Preferencias guardadas: solo cookies necesarias.', 'success');
};


/* ── Mobile Search Bar en home ──────────────────────────────── */
(function () {
  const msb = document.querySelector('.msb-input');
  if (!msb) return;

  msb.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const val = msb.value.trim();
      if (val) window.location.href = `/inmuebles#q=${encodeURIComponent(val)}`;
    }
  });

  const btn = document.querySelector('.msb-btn');
  if (btn) {
    btn.addEventListener('click', () => {
      const val = msb.value.trim();
      window.location.href = `/inmuebles${val ? '?q=' + encodeURIComponent(val) : ''}`;
    });
  }
})();


/* ── Footer: mapa cuadrado + sellos de confianza ─────────────── */
(function () {
  const MAPS = 'https://www.google.com/maps/search/?api=1&query=Carrer+de+Mej%C3%ADa+Lequerica,+42,+08028+Barcelona';
  const MAP_EMBED = 'https://maps.google.com/maps?q=Carrer+de+Mej%C3%ADa+Lequerica,+42,+Les+Corts,+08028+Barcelona&t=m&z=17&ie=UTF8&iwloc=&output=embed';
  const SEAL_BASE = 'imagenes/sello confianza/';
  const SEALS = [
    { src: 'Sello-Confianza-Online.png', alt: 'Sello Confianza Online', cls: '' },
    { src: 'api.jpg', alt: 'Agente de la Propiedad Inmobiliaria — API', cls: '' },
    { src: 'efqm500.png', alt: 'EFQM 500+ Excelencia', cls: 'footer-trust-tall' },
    { src: 'RGPD.jpg', alt: 'Cumplimiento RGPD', cls: 'footer-trust-wide' },
    { src: 'pyme_innovadora_meic-SP_web.png', alt: 'PYME Innovadora — Ministerio de Ciencia e Innovación', cls: 'footer-trust-wide' },
    { src: 'banner-consejo.jpg', alt: 'Consejo General de los Colegios de Agentes de la Propiedad Inmobiliaria de España', cls: 'footer-trust-wide' },
  ];

  function sealCellClass(cls) {
    let out = 'footer-trust-logo-cell';
    if (cls && cls.includes('wide')) out += ' footer-trust-logo-cell--wide';
    if (cls && cls.includes('tall')) out += ' footer-trust-logo-cell--tall';
    return out;
  }

  function buildTrustPanel(includeMap) {
    const logos = SEALS.map(s =>
      `<div class="${sealCellClass(s.cls)}"><img src="${SEAL_BASE + s.src}" alt="${s.alt}" loading="lazy" decoding="async"/></div>`
    ).join('');

    const mapBlock = includeMap
      ? `<div class="footer-trust-map">
          <iframe src="${MAP_EMBED}" loading="lazy" allowfullscreen referrerpolicy="no-referrer-when-downgrade" title="Mapa oficinas NuevaHabitat — Les Corts, Barcelona"></iframe>
        </div>`
      : '';

    return (
      '<div class="footer-trust-panel">' +
        '<div class="footer-trust-body">' +
          mapBlock +
          '<div class="footer-trust-content">' +
            '<p class="footer-trust-title">Oficinas y sellos de confianza</p>' +
            `<p class="footer-trust-addr">Carrer de Mejía Lequerica, 42, Les Corts, 08028 Barcelona` +
            `<a href="${MAPS}" target="_blank" rel="noopener"> · Google Maps</a></p>` +
            `<div class="footer-trust-logos">${logos}</div>` +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function initFooterExtras() {
    const footer = document.querySelector('footer .container');
    if (!footer) return;

    footer.querySelector('.footer-map-block')?.remove();

    const brand = footer.querySelector('.footer-brand');
    if (brand && !brand.querySelector('.footer-office') && !brand.textContent.includes('Mejía Lequerica')) {
      const office = document.createElement('p');
      office.className = 'footer-office';
      office.innerHTML =
        '<span class="footer-office-label">Oficinas</span>' +
        `<a href="${MAPS}" target="_blank" rel="noopener">Carrer de Mejía Lequerica, 42<br/>Les Corts, 08028 Barcelona</a>`;
      brand.appendChild(office);
    }

    footer.querySelectorAll('.footer-col').forEach(col => {
      const h4 = col.querySelector('h4');
      if (!h4 || !/contacto/i.test(h4.textContent)) return;
      if (col.querySelector('a[href*="Mej"]')) return;
      const ul = col.querySelector('ul');
      if (!ul) return;
      const li = document.createElement('li');
      li.innerHTML =
        `<a href="${MAPS}" target="_blank" rel="noopener" class="footer-addr">` +
        'Carrer de Mejía Lequerica, 42<br/>Les Corts, 08028 Barcelona</a>';
      ul.appendChild(li);
    });

    const includeMap = true;
    let trust = footer.querySelector('.footer-trust');

    if (trust?.querySelector('.footer-trust-panel')) {
      trust.innerHTML = buildTrustPanel(includeMap);
      return;
    }

    if (trust) trust.remove();

    trust = document.createElement('div');
    trust.className = 'footer-trust';
    trust.innerHTML = buildTrustPanel(includeMap);

    const bottom = footer.querySelector('.footer-bottom');
    if (bottom) footer.insertBefore(trust, bottom);
    else footer.appendChild(trust);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initFooterExtras);
  } else {
    initFooterExtras();
  }
})();


/* ── PWA: instalar app en móvil (páginas públicas / clientes) ─ */
(function initPublicPwa() {
  const path = (location.pathname || '/').replace(/\.html$/, '');
  if (/^\/(panel|admin-panel)(\/|$)/.test(path)) return;
  if (document.querySelector('link[rel="manifest"][href*="admin"]')) return;
  if (document.querySelector('link[rel="manifest"][href*="panel"]')) return;

  function injectHeadTags() {
    if (!document.querySelector('link[rel="manifest"]')) {
      const link = document.createElement('link');
      link.rel = 'manifest';
      link.href = '/manifest-web.json';
      document.head.appendChild(link);
    }
    if (!document.querySelector('meta[name="theme-color"]')) {
      const theme = document.createElement('meta');
      theme.name = 'theme-color';
      theme.content = '#0d0d0d';
      document.head.appendChild(theme);
    }
    if (!document.querySelector('meta[name="apple-mobile-web-app-capable"]')) {
      const cap = document.createElement('meta');
      cap.name = 'apple-mobile-web-app-capable';
      cap.content = 'yes';
      document.head.appendChild(cap);
    }
    if (!document.querySelector('meta[name="apple-mobile-web-app-title"]')) {
      const title = document.createElement('meta');
      title.name = 'apple-mobile-web-app-title';
      title.content = 'NuevaHabitat';
      document.head.appendChild(title);
    }
    if (!document.querySelector('link[rel="apple-touch-icon"]')) {
      const icon = document.createElement('link');
      icon.rel = 'apple-touch-icon';
      icon.href = '/imagenes/Logo/logosinfondo2.png';
      document.head.appendChild(icon);
    }
  }

  function bootPwa() {
    if (!window.nhPwaInstall || window.__nhPublicPwaBooted) return;
    window.__nhPublicPwaBooted = true;
    window.nhPwaInstall.init({
      app: 'web',
      swUrl: '/sw-site.js',
      storageKey: 'nh_pwa_dismiss_web',
      title: 'Instala NuevaHabitat en tu móvil',
      hint: 'Acceso rápido en tu pantalla de inicio, como una app',
      mobileOnly: true,
      delayMs: 1200,
    });
  }

  function loadInstaller() {
    injectHeadTags();
    if (window.nhPwaInstall) {
      bootPwa();
      return;
    }
    const s = document.createElement('script');
    s.src = '/js/nh-pwa-install.js?v=20261215';
    s.onload = bootPwa;
    s.onerror = () => {};
    document.head.appendChild(s);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadInstaller);
  } else {
    loadInstaller();
  }
})();

/* ── Reseñas Google (widget tras testimonios) ─────────────── */
(function initNhGoogleReviewsLoader() {
  const path = (location.pathname || '/').replace(/\.html$/, '');
  if (/^\/(panel|admin-panel|login)(\/|$)/.test(path)) return;
  if (document.body?.dataset?.nhNoGoogleReviews === '1') return;
  if (document.querySelector('script[src*="nh-google-reviews"]')) return;

  const s = document.createElement('script');
  s.src = '/js/nh-google-reviews.js?v=20261215';
  s.defer = true;
  document.head.appendChild(s);
})();
