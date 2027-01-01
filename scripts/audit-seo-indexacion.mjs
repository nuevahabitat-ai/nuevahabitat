#!/usr/bin/env node
/** Auditoría rápida: sitemap + cabeceras (redirect / noindex). */
const SITE = 'https://www.nuevahabitat.com';

async function head(url) {
  try {
    const r = await fetch(url, { redirect: 'manual' });
    const robots = (r.headers.get('x-robots-tag') || '').toLowerCase();
    return { status: r.status, loc: r.headers.get('location'), robots };
  } catch (e) {
    return { error: e.message };
  }
}

const sm = await (await fetch(`${SITE}/sitemap.xml`)).text();
const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
console.log('URLs en sitemap:', locs.length);

const samples = [
  `${SITE}/venta-clasica-barcelona`,
  `${SITE}/blog-articulo?slug=foo`,
  `${SITE}/blog/foo`,
  `${SITE}/gracias`,
  `${SITE}/panel`,
  ...locs.filter((u) => /venta-(clasica|integral)/.test(u)).slice(0, 2),
];

for (const url of samples) {
  const h = await head(url);
  console.log(url.replace(SITE, ''), '→', JSON.stringify(h));
}

const missing = ['venta-clasica-barcelona', 'venta-integral-barcelona', 'comprar-piso-barcelona'].filter(
  (slug) => !locs.some((u) => u.endsWith('/' + slug)),
);
if (missing.length) console.warn('Faltan en sitemap (local):', missing.join(', '));
else console.log('OK: hubs venta/compra presentes en sitemap público.');