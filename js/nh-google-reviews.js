/**
 * Widget reseñas Google — montaje automático (main.js).
 */
(function () {
  const CLAMP = 160;

  const STYLES = `
.nh-greviews{padding:clamp(3.25rem,6vw,4.75rem) 0;background:#fff;border-top:1px solid var(--crema-dark)}
.nh-greviews--from-testimonios{background:var(--crema);border-top:none}
.nh-greviews__title{font-family:var(--font-serif);font-size:clamp(1.5rem,2.8vw,2rem);text-align:center;margin:0 0 2rem;color:var(--negro)}
.nh-greviews__layout{display:grid;grid-template-columns:minmax(0,220px) minmax(0,1fr);gap:2rem;align-items:stretch}
.nh-greviews__summary{text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1.25rem .75rem}
.nh-greviews__label{font-size:.8125rem;font-weight:700;letter-spacing:.08em;color:var(--gris-medio);margin-bottom:.35rem}
.nh-greviews__stars{color:#f4b400;font-size:1.35rem;letter-spacing:.05em;margin:.25rem 0 .5rem}
.nh-greviews__count{font-size:.8125rem;color:var(--gris-texto);margin:0 0 1rem}
.nh-greviews__count strong{text-decoration:underline;font-weight:600}
.nh-greviews__glogo{width:44px;height:44px;margin-bottom:1rem}
.nh-greviews__maps{font-size:.875rem;font-weight:600;color:var(--oro);text-decoration:none}
.nh-greviews__maps:hover{text-decoration:underline}
.nh-greviews__carousel{position:relative;min-width:0}
.nh-greviews__track{display:flex;gap:1rem;overflow-x:auto;scroll-snap-type:x mandatory;scroll-behavior:smooth;padding:.25rem .25rem 1rem;-webkit-overflow-scrolling:touch;scrollbar-width:thin}
.nh-greviews__track::-webkit-scrollbar{height:6px}
.nh-greviews__card{flex:0 0 min(320px,88vw);scroll-snap-align:start;background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:1.15rem 1.2rem 1.1rem;box-shadow:0 8px 28px rgba(15,23,42,.06)}
.nh-greviews__card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.5rem;margin-bottom:.5rem}
.nh-greviews__avatar{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:.875rem;color:#fff;flex-shrink:0}
.nh-greviews__meta{flex:1;min-width:0}
.nh-greviews__author{font-size:.875rem;font-weight:600;color:var(--negro);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nh-greviews__date{font-size:.75rem;color:var(--gris-medio)}
.nh-greviews__gicon{width:22px;height:22px;flex-shrink:0;opacity:.85}
.nh-greviews__card-stars{color:#f4b400;font-size:.75rem;margin-bottom:.45rem}
.nh-greviews__text{font-size:.8125rem;line-height:1.6;color:var(--gris-texto);margin:0}
.nh-greviews__more{margin-top:.5rem;padding:0;border:0;background:0;font-size:.8125rem;font-weight:600;color:var(--oro);cursor:pointer}
.nh-greviews__nav{position:absolute;top:50%;transform:translateY(-50%);width:36px;height:36px;border-radius:50%;border:1px solid var(--crema-dark);background:#fff;box-shadow:0 4px 14px rgba(0,0,0,.08);cursor:pointer;font-size:1.1rem;line-height:1;color:var(--negro);z-index:2}
.nh-greviews__nav--prev{left:-12px}
.nh-greviews__nav--next{right:-12px}
.nh-greviews__nav:disabled{opacity:.35;cursor:default}
.nh-greviews__foot{text-align:center;margin-top:1.5rem}
.nh-greviews__foot a{color:var(--oro);font-weight:600;font-size:.875rem}
@media(max-width:900px){
  .nh-greviews{padding:3.25rem 0}
  .nh-greviews__layout{grid-template-columns:1fr;gap:1.25rem}
  .nh-greviews__summary{padding-bottom:0}
  .nh-greviews__title{margin-bottom:1.35rem;padding:0 .25rem}
  .nh-greviews__carousel{padding:0 .15rem}
  .nh-greviews__card{flex:0 0 min(300px,calc(100vw - 2.75rem))}
  .nh-greviews__track{padding:.25rem .35rem 1rem;margin:0 -.15rem}
  .nh-greviews__nav{width:40px;height:40px;min-width:40px;min-height:40px}
  .nh-greviews__nav--prev{left:2px}
  .nh-greviews__nav--next{right:2px}
}`;

  const G_PATHS = `<path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.5 6.1 29.5 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.5 15.1 18.9 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.5 6.1 29.5 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.1 0 9.8-2 13.3-5.2l-6.1-5.1C29.2 35.8 26.7 36 24 36c-5.2 0-9.6-3.4-11.2-8.1l-6.6 5.1C9.7 39.7 16.3 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.9 2.6-2.7 4.8-5.1 6.2l6.1 5.1c3.6-3.3 6-8.2 6-13.8 0-1.3-.1-2.7-.4-3.5z"/>`;
  const gLogo = (cls) => `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">${G_PATHS}</svg>`;

  function avatarColor(name) {
    const hues = [210, 280, 24, 160, 340, 45];
    let h = 0;
    for (let i = 0; i < (name || '').length; i++) h = (h + name.charCodeAt(i)) % hues.length;
    return `hsl(${hues[h]} 55% 45%)`;
  }

  function stars(n) {
    return '★★★★★'.slice(0, Math.max(0, Math.min(5, n || 5)));
  }

  function injectStyles() {
    if (document.getElementById('nh-greviews-style')) return;
    const s = document.createElement('style');
    s.id = 'nh-greviews-style';
    s.textContent = STYLES;
    document.head.appendChild(s);
  }

  function mountSection() {
    if (document.getElementById('resenas-google')) return document.getElementById('resenas-google');
    const section = document.createElement('section');
    section.className = 'nh-greviews';
    section.id = 'resenas-google';
    section.setAttribute('aria-labelledby', 'nh-greviews-title');
    section.innerHTML = '<div class="container"><div class="nh-greviews__root"></div></div>';

    const anchor =
      document.getElementById('testimonios') ||
      document.querySelector('[data-nh-testimonials]') ||
      document.querySelector('.testimonios');
    if (anchor && anchor.parentNode) {
      section.classList.add('nh-greviews--from-testimonios');
      anchor.replaceWith(section);
    } else {
      const footer = document.querySelector('footer');
      if (footer && footer.parentNode) footer.parentNode.insertBefore(section, footer);
      else document.body.appendChild(section);
    }
    return section;
  }

  function renderCard(rev, idx) {
    const name = rev.author || 'Cliente';
    const initial = name.trim().charAt(0).toUpperCase() || 'C';
    const long = (rev.text || '').length > CLAMP;
    const short = long ? `${rev.text.slice(0, CLAMP).trim()}…` : rev.text;
    return `<article class="nh-greviews__card" data-idx="${idx}">
      <div class="nh-greviews__card-head">
        <div style="display:flex;gap:.65rem;align-items:center;min-width:0;flex:1">
          ${rev.profilePhotoUrl
    ? `<img src="${rev.profilePhotoUrl}" alt="" class="nh-greviews__avatar" width="40" height="40" style="object-fit:cover;border-radius:50%"/>`
    : `<span class="nh-greviews__avatar" style="background:${avatarColor(name)}">${initial}</span>`}
          <div class="nh-greviews__meta">
            <div class="nh-greviews__author">${name}</div>
            <div class="nh-greviews__date">${rev.relativeDate || ''}</div>
          </div>
        </div>
        ${gLogo('nh-greviews__gicon')}
      </div>
      <div class="nh-greviews__card-stars" aria-label="${rev.rating || 5} estrellas">${stars(rev.rating)}</div>
      <p class="nh-greviews__text" data-short>${short}</p>
      ${long ? `<button type="button" class="nh-greviews__more" data-full="${encodeURIComponent(rev.text)}">Leer más</button>` : ''}
    </article>`;
  }

  function render(data) {
    injectStyles();
    const section = mountSection();
    const root = section.querySelector('.nh-greviews__root');
    const maps = data.mapsUrl || 'https://www.google.com/maps/search/?api=1&query=NuevaHabitat+Barcelona';
    const count = data.totalCount || (data.reviews || []).length;
    const rating = data.rating || 5;
    const cards = (data.reviews || []).map(renderCard).join('');

    root.innerHTML = `
      <h2 class="nh-greviews__title" id="nh-greviews-title">Lo que dicen nuestros clientes</h2>
      <div class="nh-greviews__layout">
        <aside class="nh-greviews__summary">
          <p class="nh-greviews__label">EXCELENTE</p>
          <p class="nh-greviews__stars" aria-hidden="true">${stars(Math.round(rating))}</p>
          <p class="nh-greviews__count">A base de <strong>${count} reseñas</strong></p>
          ${gLogo('nh-greviews__glogo')}
          <a class="nh-greviews__maps" href="${maps}" target="_blank" rel="noopener noreferrer">Ver en Google →</a>
        </aside>
        <div class="nh-greviews__carousel">
          <button type="button" class="nh-greviews__nav nh-greviews__nav--prev" aria-label="Reseña anterior">‹</button>
          <div class="nh-greviews__track" tabindex="0">${cards}</div>
          <button type="button" class="nh-greviews__nav nh-greviews__nav--next" aria-label="Reseña siguiente">›</button>
        </div>
      </div>
      <p class="nh-greviews__foot">
        <a href="${maps}" target="_blank" rel="noopener noreferrer">Todas las opiniones en Google sobre ${data.businessName || 'Nueva Habitat'}</a>
      </p>`;

    const track = root.querySelector('.nh-greviews__track');
    const prev = root.querySelector('.nh-greviews__nav--prev');
    const next = root.querySelector('.nh-greviews__nav--next');
    const scroll = (dir) => {
      const w = track.querySelector('.nh-greviews__card')?.offsetWidth || 320;
      track.scrollBy({ left: dir * (w + 16), behavior: 'smooth' });
    };
    prev.addEventListener('click', () => scroll(-1));
    next.addEventListener('click', () => scroll(1));

    root.querySelectorAll('.nh-greviews__more').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.previousElementSibling;
        const full = decodeURIComponent(btn.getAttribute('data-full') || '');
        if (btn.dataset.expanded === '1') {
          p.textContent = `${full.slice(0, CLAMP).trim()}…`;
          btn.textContent = 'Leer más';
          btn.dataset.expanded = '0';
        } else {
          p.textContent = full;
          btn.textContent = 'Leer menos';
          btn.dataset.expanded = '1';
        }
      });
    });
  }

  async function loadData() {
    try {
      const r = await fetch('/api/google-reviews', { credentials: 'same-origin' });
      if (r.ok) return r.json();
    } catch {
      /* sin API */
    }
    try {
      const r2 = await fetch('/data/google-reviews.json', { credentials: 'same-origin' });
      if (r2.ok) return r2.json();
    } catch {
      /* static */
    }
    return null;
  }

  async function init() {
    const data = await loadData();
    if (!data || !data.reviews?.length) return;
    render(data);
  }

  window.NhGoogleReviews = { init, render };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();