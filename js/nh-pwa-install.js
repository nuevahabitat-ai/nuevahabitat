/** Banner PWA: Instalar (nativo si hay prompt) u Omitir — solo móvil */
(function () {
  let deferredPrompt = null;
  let activeConfig = null;
  let uiRef = null;

  function isMobile() {
    return window.matchMedia('(max-width: 900px)').matches
      || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '');
  }

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true;
  }

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent || '')
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function isDismissed(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return false;
      const ts = parseInt(raw, 10);
      if (!Number.isFinite(ts)) return false;
      return Date.now() - ts < 7 * 24 * 60 * 60 * 1000;
    } catch (_) {
      return false;
    }
  }

  function dismiss(key) {
    try { localStorage.setItem(key, String(Date.now())); } catch (_) {}
  }

  function injectStyles() {
    if (document.getElementById('nh-pwa-install-style')) return;
    const s = document.createElement('style');
    s.id = 'nh-pwa-install-style';
    s.textContent = `
.nh-pwa-install{position:fixed;left:0;right:0;bottom:calc(62px + env(safe-area-inset-bottom,0px));z-index:100025;padding:.5rem .75rem;pointer-events:none;opacity:0;transform:translateY(110%);transition:transform .35s ease,opacity .35s ease;box-sizing:border-box;max-width:100vw}
.nh-pwa-install.show{opacity:1;transform:translateY(0);pointer-events:auto}
.nh-pwa-install-inner{display:flex;flex-direction:column;gap:.65rem;background:linear-gradient(135deg,#1a1a1a,#2a241c);border:1px solid rgba(184,147,106,.35);border-radius:14px;padding:.75rem .85rem;box-shadow:0 12px 40px rgba(0,0,0,.45);max-width:520px;margin:0 auto;width:100%;box-sizing:border-box}
.nh-pwa-install-top{display:flex;align-items:flex-start;gap:.65rem}
.nh-pwa-install-icon{width:40px;height:40px;border-radius:10px;flex-shrink:0;object-fit:contain;background:#0d0d0d;padding:4px}
.nh-pwa-install-body{flex:1;min-width:0}
.nh-pwa-install-body strong{display:block;font-size:.8125rem;color:#fff;margin-bottom:.2rem;line-height:1.3}
.nh-pwa-install-body p{margin:0;font-size:.72rem;color:rgba(255,255,255,.72);line-height:1.45;overflow-wrap:anywhere}
.nh-pwa-install-steps{margin:.45rem 0 0;padding-left:1.1rem;font-size:.68rem;color:rgba(255,255,255,.78);line-height:1.45}
.nh-pwa-install-steps[hidden]{display:none}
.nh-pwa-install-actions{display:flex;gap:.5rem;width:100%}
.nh-pwa-install-btn{flex:1;background:#b8936a;border:none;color:#0d0d0d;font-weight:700;font-size:.8125rem;padding:.65rem .75rem;border-radius:10px;cursor:pointer;font-family:inherit;line-height:1.25;min-height:44px}
.nh-pwa-install-btn:disabled{opacity:.45;cursor:not-allowed}
.nh-pwa-install-skip{flex:0 0 auto;background:transparent;border:1px solid rgba(255,255,255,.28);color:#fff;font-weight:600;font-size:.8125rem;padding:.65rem 1rem;border-radius:10px;cursor:pointer;font-family:inherit;min-height:44px;min-width:5.5rem}
.nh-pwa-install-skip:hover,.nh-pwa-install-skip:focus-visible{border-color:rgba(255,255,255,.5)}
@media(min-width:901px){.nh-pwa-install{display:none!important}}`;
    document.head.appendChild(s);
  }

  function ensureBar(config) {
    if (config.barEl) return config.barEl;
    let bar = document.getElementById('nhPwaInstallBar');
    if (bar) return bar;

    bar = document.createElement('div');
    bar.id = 'nhPwaInstallBar';
    bar.className = 'nh-pwa-install';
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-labelledby', 'nhPwaInstallTitle');
    bar.setAttribute('aria-modal', 'false');
    bar.innerHTML = `
      <div class="nh-pwa-install-inner">
        <div class="nh-pwa-install-top">
          <img class="nh-pwa-install-icon" src="/imagenes/Logo/logosinfondo2.png" alt="" width="44" height="44"/>
          <div class="nh-pwa-install-body">
            <strong id="nhPwaInstallTitle">${config.title || 'Instala NuevaHabitat'}</strong>
            <p id="nhPwaInstallHint">${config.hint || 'Acceso rápido como app en tu pantalla de inicio'}</p>
            <ol id="nhPwaInstallSteps" class="nh-pwa-install-steps" hidden>
              <li>Pulsa <strong>Compartir</strong> en Safari</li>
              <li>Elige <strong>Añadir a pantalla de inicio</strong></li>
              <li>Confirma con <strong>Añadir</strong></li>
            </ol>
          </div>
        </div>
        <div class="nh-pwa-install-actions">
          <button type="button" class="nh-pwa-install-btn" id="nhPwaInstallBtn">Instalar</button>
          <button type="button" class="nh-pwa-install-skip" id="nhPwaInstallSkip">Omitir</button>
        </div>
      </div>`;
    document.body.appendChild(bar);
    return bar;
  }

  function bindExistingBar(config) {
    const bar = document.querySelector(config.barSelector);
    if (!bar) return null;
    const btn = config.installBtnSelector
      ? document.querySelector(config.installBtnSelector)
      : bar.querySelector('.nh-pwa-install-btn, #nhPwaInstallBtn, button');
    const skip = config.skipBtnSelector
      ? document.querySelector(config.skipBtnSelector)
      : bar.querySelector('.nh-pwa-install-skip, #nhPwaInstallSkip');
    return {
      bar,
      btn,
      skip,
      steps: bar.querySelector('.nh-pwa-install-steps, #nhPwaInstallSteps'),
    };
  }

  function canNativeInstall() {
    return !!deferredPrompt;
  }

  function refreshInstallButton(ui, config) {
    const hint = ui.bar.querySelector('#nhPwaInstallHint');
    const steps = ui.steps;
    const btn = ui.btn;
    if (!btn) return;

    btn.disabled = false;

    if (canNativeInstall()) {
      if (hint) hint.textContent = config.hint || 'Instálala en la pantalla de inicio con un toque.';
      if (steps) steps.hidden = true;
      btn.textContent = 'Instalar';
      return;
    }

    if (isIOS()) {
      if (hint) {
        hint.textContent = steps && !steps.hidden
          ? 'Sigue estos pasos en Safari:'
          : (config.hint || 'Acceso rápido como app. Pulsa Instalar para ver los pasos.');
      }
      btn.textContent = steps && !steps.hidden ? 'Instalar' : 'Instalar';
      return;
    }

    if (hint) {
      hint.textContent = steps && !steps.hidden
        ? 'En Chrome: menú ⋮ → «Instalar aplicación» o «Añadir a pantalla de inicio».'
        : 'Pulsa Instalar para ver cómo añadirla al móvil.';
    }
    btn.textContent = 'Instalar';
  }

  async function onInstallClick(ui, config) {
    if (canNativeInstall()) {
      try {
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
      } catch (_) {
        /* ignore */
      }
      deferredPrompt = null;
      hideBar(ui, config);
      return;
    }

    const steps = ui.steps;
    if (steps && steps.hidden) {
      if (!isIOS()) {
        steps.innerHTML = `
            <li>Abre el menú del navegador (<strong>⋮</strong> en Chrome)</li>
            <li>Pulsa <strong>Instalar aplicación</strong> o <strong>Añadir a pantalla de inicio</strong></li>
            <li>Confirma y listo</li>`;
      }
      steps.hidden = false;
      ui.bar.setAttribute('aria-expanded', 'true');
      refreshInstallButton(ui, config);
      try {
        steps.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } catch (_) {
        /* ignore */
      }
      return;
    }

    if (!canNativeInstall()) return;
    hideBar(ui, config);
  }

  function showBar(ui, config) {
    refreshInstallButton(ui, config);
    ui.bar.classList.add('show');
    document.body.classList.add('nh-pwa-install-open');
  }

  function hideBar(ui, config) {
    ui.bar.classList.remove('show');
    document.body.classList.remove('nh-pwa-install-open');
    dismiss(config.storageKey || 'nh_pwa_dismiss');
  }

  async function registerSw(swUrl) {
    if (!swUrl || !('serviceWorker' in navigator)) return;
    try {
      await navigator.serviceWorker.register(swUrl, { scope: '/' });
    } catch (e) {
      console.warn('PWA SW:', e);
    }
  }

  function wireUi(ui, config) {
    if (ui.btn && !ui.btn.dataset.nhPwaWired) {
      ui.btn.dataset.nhPwaWired = '1';
      ui.btn.addEventListener('click', () => onInstallClick(ui, config));
    }
    if (ui.skip && !ui.skip.dataset.nhPwaWired) {
      ui.skip.dataset.nhPwaWired = '1';
      ui.skip.addEventListener('click', () => hideBar(ui, config));
    }
    const legacyDismiss = ui.bar.querySelector('.nh-pwa-install-dismiss');
    if (legacyDismiss && !legacyDismiss.dataset.nhPwaWired) {
      legacyDismiss.dataset.nhPwaWired = '1';
      legacyDismiss.addEventListener('click', () => hideBar(ui, config));
    }
  }

  function init(config) {
    if (!config || activeConfig) return;
    activeConfig = config;

    if (config.mobileOnly !== false && !isMobile()) return;
    if (isStandalone()) return;
    if (isDismissed(config.storageKey || 'nh_pwa_dismiss')) return;

    injectStyles();
    registerSw(config.swUrl);

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (activeConfig === config && uiRef) {
        refreshInstallButton(uiRef, config);
        if (!uiRef.bar.classList.contains('show')) showBar(uiRef, config);
      }
    });

    uiRef = bindExistingBar(config);
    if (!uiRef || !uiRef.bar) {
      const bar = ensureBar(config);
      uiRef = {
        bar,
        btn: bar.querySelector('#nhPwaInstallBtn'),
        skip: bar.querySelector('#nhPwaInstallSkip'),
        steps: bar.querySelector('#nhPwaInstallSteps'),
      };
    }

    wireUi(uiRef, config);

    requestAnimationFrame(() => {
      setTimeout(() => showBar(uiRef, config), config.delayMs ?? 800);
    });
  }

  window.nhPwaInstall = { init, isMobile, isStandalone, isIOS };
})();