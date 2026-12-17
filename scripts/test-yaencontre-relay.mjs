// Tests offline del relay + parser de yaencontre.
// Ejecutar: node scripts/test-yaencontre-relay.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  YAENCONTRE_MUNICIPIOS,
  buildListUrl,
  buildCityListUrl,
  resolveMunicipioSlug,
  canonicalizeDetailUrl,
  listingRefFromUrl,
  parseYaencontreListingHtml,
  parseYaencontreFicha,
  isYaencontreChallenge,
  normalizeSpanishPhone,
} from '../api/_yaencontre-parse.js';
import {
  handleYaencontreRelay,
  isYaencontreListUrl,
  isYaencontreDetailUrl,
  resetYaencontreRelayState,
} from '../api/_yaencontre-relay.js';

const fixture = (name) => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

function mockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: undefined,
    ended: false,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    end() { this.ended = true; return this; },
  };
  return res;
}

function mockReq(method = 'POST', ip = '1.2.3.4') {
  return { method, headers: { 'x-forwarded-for': ip }, socket: { remoteAddress: ip } };
}

async function callRelay(body, { req = mockReq(), res = mockRes() } = {}) {
  await handleYaencontreRelay(req, res, body);
  return res;
}

// --- URL builders / slugs -------------------------------------------------
await test('slug mapping for all municipios de Barcelona + barcelones', () => {
  assert.equal(resolveMunicipioSlug('barcelona'), 'barcelona');
  assert.equal(resolveMunicipioSlug('l-hospitalet-de-llobregat'), 'hospitalet-de-llobregat-l');
  assert.equal(resolveMunicipioSlug('hospitalet-de-llobregat'), 'hospitalet-de-llobregat-l');
  assert.equal(resolveMunicipioSlug('santa-coloma-de-gramenet'), 'santa-coloma-de-gramanet');
  assert.equal(resolveMunicipioSlug('gava'), 'gava');
  for (const m of [
    'badalona', 'esplugues-de-llobregat', 'sant-boi-de-llobregat', 'sant-joan-despi',
    'sant-feliu-de-llobregat', 'cornella-de-llobregat', 'sant-adria-de-besos',
    'el-prat-de-llobregat', 'viladecans', 'castelldefels', 'barcelones',
  ]) assert.match(resolveMunicipioSlug(m), /^[a-z-]+$/);
  assert.ok(Object.keys(YAENCONTRE_MUNICIPIOS).length >= 14);
});

await test('buildCityListUrl + paginación', () => {
  assert.equal(
    buildCityListUrl('barcelona', 1),
    'https://www.yaencontre.com/venta/pisos/barcelona/e-particulares',
  );
  assert.equal(
    buildCityListUrl('l-hospitalet-de-llobregat', 2),
    'https://www.yaencontre.com/venta/pisos/hospitalet-de-llobregat-l/e-particulares/pag-2',
  );
});

await test('buildListUrl respeta página existente y quita hash', () => {
  const u = 'https://www.yaencontre.com/venta/pisos/barcelona/e-particulares/pag-3#frag';
  assert.equal(buildListUrl(u, 1), 'https://www.yaencontre.com/venta/pisos/barcelona/e-particulares');
  assert.equal(buildListUrl(u, 4), 'https://www.yaencontre.com/venta/pisos/barcelona/e-particulares/pag-4');
});

await test('canonicalizeDetailUrl + listingRefFromUrl', () => {
  const c = canonicalizeDetailUrl('/venta/piso/inmueble-u15822132_58056809?foo=1#x');
  assert.equal(c, 'https://www.yaencontre.com/venta/piso/inmueble-u15822132_58056809');
  assert.equal(listingRefFromUrl(c), 'u15822132_58056809');
  assert.equal(canonicalizeDetailUrl('https://evil.com/venta/piso/inmueble-u1'), '');
});

await test('isYaencontreListUrl / isYaencontreDetailUrl', () => {
  assert.equal(isYaencontreListUrl('https://www.yaencontre.com/venta/pisos/barcelona/e-particulares'), true);
  assert.equal(isYaencontreListUrl('https://www.yaencontre.com/venta/pisos/barcelona/e-particulares/pag-2'), true);
  assert.equal(isYaencontreListUrl('https://www.yaencontre.com/venta/pisos/barcelona'), false);
  assert.equal(isYaencontreDetailUrl('https://www.yaencontre.com/venta/piso/inmueble-u15822132_58056809'), true);
  assert.equal(isYaencontreDetailUrl('https://www.yaencontre.com/venta/pisos/barcelona/e-particulares'), false);
});

// --- Parser listado -------------------------------------------------------
await test('parseYaencontreListingHtml (fixture real Barcelona, 42 cards) → >=15 urls + nextPage', () => {
  const html = fixture('yaencontre-barcelona-lista.html');
  const r = parseYaencontreListingHtml(html, { page: 1 });
  assert.ok(r.urls.length >= 15, `urls=${r.urls.length}`);
  assert.equal(r.nextPage, 2);
  for (const u of r.urls) {
    assert.match(u.url, /^https:\/\/www\.yaencontre\.com\/venta\/piso\/inmueble-/);
    assert.ok(u.titulo);
    assert.ok(typeof u.precio === 'number' && u.precio > 0);
    assert.ok(u.municipio);
  }
  const first = r.urls[0];
  assert.equal(first.precio, 249000);
  assert.equal(first.m2, 65);
  assert.equal(first.habitaciones, 3);
  assert.equal(first.banos, 1);
  assert.equal(first.municipio, 'Barcelona');
  assert.equal(first.zona, 'Horta');
});

await test('parseYaencontreListingHtml en HTML live (si existe) da >= 15 URLs', () => {
  const livePath = new URL('./_live/barcelona-lista.html', import.meta.url);
  if (!fs.existsSync(livePath)) return; // opcional en CI
  const r = parseYaencontreListingHtml(fs.readFileSync(livePath, 'utf8'), { page: 1 });
  assert.ok(r.urls.length >= 15, `urls=${r.urls.length}`);
  assert.equal(r.nextPage, 2);
});

await test('parseYaencontreListingHtml fallback JSON-LD si no hay cards', () => {
  const html = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [{ '@type': 'SingleFamilyResidence', name: 'Piso en Horta', url: 'https://www.yaencontre.com/venta/piso/inmueble-u1_2', offers: { price: '199000' }, address: { addressLocality: 'Horta, Horta - Guinardó, Barcelona' } }],
  })}</script>`;
  const r = parseYaencontreListingHtml(html, { page: 1 });
  assert.equal(r.urls.length, 1);
  assert.equal(r.urls[0].precio, 199000);
  assert.equal(r.urls[0].municipio, 'Barcelona');
});

// --- Parser ficha ---------------------------------------------------------
await test('parseYaencontreFicha (fixture real detalle) → todos los campos', () => {
  const html = fixture('yaencontre-ficha.html');
  const url = 'https://www.yaencontre.com/venta/piso/inmueble-u15822132_58056809';
  const f = parseYaencontreFicha(html, url);
  assert.equal(f.fuente, 'yaencontre');
  assert.equal(f.url, url);
  assert.match(f.titulo, /calle Universal/);
  assert.equal(f.precio, 249000);
  assert.equal(f.m2, 65);
  assert.equal(f.habitaciones, 3);
  assert.equal(f.banos, 1);
  assert.equal(f.zona, 'Horta - Guinardó');
  assert.equal(f.barrio, 'Horta');
  assert.equal(f.municipio, 'Barcelona');
  assert.ok(f.descripcion.length > 30);
  assert.match(f.imagen_url, /^https:\/\/media\.yaencontre\.com\//);
  assert.equal(f.es_particular, true);
  // El HTML servido NO trae teléfono real (está tras "Ver teléfono" / DataDome)
  assert.equal(f.telefono, '');
  assert.ok(f.telefono_motivo.length > 10);
});

await test('parseYaencontreFicha no confunde el app-id de apple-itunes-app con teléfono', () => {
  const html = fixture('yaencontre-ficha.html');
  const f = parseYaencontreFicha(html, 'https://www.yaencontre.com/venta/piso/inmueble-u15822132_58056809');
  assert.notEqual(f.telefono, '+34860523137');
});

await test('parseYaencontreFicha usa telefono del navegador (opts) normalizado', () => {
  const html = fixture('yaencontre-ficha.html');
  const f = parseYaencontreFicha(html, 'https://www.yaencontre.com/venta/piso/inmueble-u15822132_58056809', { telefono: '612 34 56 78' });
  assert.equal(f.telefono, '+34612345678');
  assert.equal(f.telefono_motivo, '');
});

await test('normalizeSpanishPhone valida fijos/móviles y rechaza basura', () => {
  assert.equal(normalizeSpanishPhone('612345678'), '+34612345678');
  assert.equal(normalizeSpanishPhone('+34 93 123 45 67'), '+34931234567');
  assert.equal(normalizeSpanishPhone('931234567'), '+34931234567');
  assert.equal(normalizeSpanishPhone('12345'), '');
  assert.equal(normalizeSpanishPhone(''), '');
});

// --- Challenge Cloudflare -------------------------------------------------
await test('isYaencontreChallenge detecta interstitial CF y no la página real', () => {
  assert.equal(isYaencontreChallenge('<title>Just a moment...</title><script src="/cdn-cgi/challenge-platform/x"></script>'), true);
  assert.equal(isYaencontreChallenge('<title>Attention Required! | Cloudflare</title>'), true);
  assert.equal(isYaencontreChallenge(fixture('yaencontre-barcelona-lista.html')), false);
  assert.equal(isYaencontreChallenge(fixture('yaencontre-ficha.html')), false);
});

// --- Relay handlers -------------------------------------------------------
await test('relay mode lista con html renderizado → ok y urls (sin red)', async () => {
  resetYaencontreRelayState();
  const html = fixture('yaencontre-barcelona-lista.html');
  const res = await callRelay({
    mode: 'lista',
    url: 'https://www.yaencontre.com/venta/pisos/barcelona/e-particulares',
    page: 1,
    html,
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.ok(res.body.urls.length >= 3);
  assert.equal(res.body.nextPage, 2);
});

await test('relay mode lista con html live (si existe) → >= 15 urls', async () => {
  const livePath = new URL('./_live/barcelona-lista.html', import.meta.url);
  if (!fs.existsSync(livePath)) return;
  resetYaencontreRelayState();
  const res = await callRelay({
    mode: 'lista',
    municipio: 'barcelona',
    page: 1,
    html: fs.readFileSync(livePath, 'utf8'),
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.ok(res.body.urls.length >= 15, `urls=${res.body.urls.length}`);
});

await test('relay mode lista con challenge html → ok:false error yaencontre_cf', async () => {
  resetYaencontreRelayState();
  const res = await callRelay({
    mode: 'lista',
    url: 'https://www.yaencontre.com/venta/pisos/barcelona/e-particulares',
    page: 1,
    html: '<html><head><title>Just a moment...</title></head><body><script src="/cdn-cgi/challenge-platform/h/b/orchestrate/chl_page/v1"></script>'.padEnd(300, ' ') + '</body></html>',
  });
  assert.equal(res.body.ok, false);
  assert.equal(res.body.error, 'yaencontre_cf');
});

await test('relay mode ficha con html + telefono del navegador', async () => {
  resetYaencontreRelayState();
  const html = fixture('yaencontre-ficha.html');
  const res = await callRelay({
    mode: 'ficha',
    url: 'https://www.yaencontre.com/venta/piso/inmueble-u15822132_58056809',
    html,
    telefono: '+34 612 34 56 78',
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.data.telefono, '+34612345678');
  assert.equal(res.body.data.precio, 249000);
  assert.equal(res.body.data.municipio, 'Barcelona');
});

await test('relay mode ficha con html sin teléfono → ok con motivo', async () => {
  resetYaencontreRelayState();
  const res = await callRelay({
    mode: 'ficha',
    url: 'https://www.yaencontre.com/venta/piso/inmueble-u15822132_58056809',
    html: fixture('yaencontre-ficha.html'),
  });
  assert.equal(res.body.ok, true);
  assert.equal(res.body.data.telefono, '');
  assert.ok(res.body.data.telefono_motivo);
});

await test('relay valida URLs y método', async () => {
  resetYaencontreRelayState();
  const badUrl = await callRelay({ mode: 'lista', url: 'https://example.com/foo' });
  assert.equal(badUrl.statusCode, 400);
  const badFicha = await callRelay({ mode: 'ficha', url: 'https://www.yaencontre.com/venta/pisos/barcelona/e-particulares' });
  assert.equal(badFicha.statusCode, 400);
  const badMode = await callRelay({ mode: 'otro' });
  assert.equal(badMode.statusCode, 400);
  const res405 = await callRelay({}, { req: mockReq('GET') });
  assert.equal(res405.statusCode, 405);
});

await test('relay rate limit 30 req/min por IP → 31ª devuelve 429', async () => {
  resetYaencontreRelayState();
  const html = fixture('yaencontre-barcelona-lista.html');
  const ip = '9.9.9.9';
  for (let i = 0; i < 30; i++) {
    const res = await callRelay({ mode: 'lista', url: 'https://www.yaencontre.com/venta/pisos/barcelona/e-particulares', page: 1, html }, { req: mockReq('POST', ip) });
    assert.equal(res.statusCode, 200);
  }
  const res31 = await callRelay({ mode: 'lista', url: 'https://www.yaencontre.com/venta/pisos/barcelona/e-particulares', page: 1, html }, { req: mockReq('POST', ip) });
  assert.equal(res31.statusCode, 429);
  assert.equal(res31.body.error, 'rate_limit');
  // otra IP no está limitada
  const other = await callRelay({ mode: 'lista', url: 'https://www.yaencontre.com/venta/pisos/barcelona/e-particulares', page: 1, html }, { req: mockReq('POST', '9.9.9.8') });
  assert.equal(other.statusCode, 200);
});

await test('relay cache 5 min: segundo fetch directo no llama a red', async () => {
  resetYaencontreRelayState();
  const html = fixture('yaencontre-barcelona-lista.html');
  const origFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(html, { status: 200, headers: { 'content-type': 'text/html' } });
  };
  try {
    const url = 'https://www.yaencontre.com/venta/pisos/barcelona/e-particulares';
    const r1 = await callRelay({ mode: 'lista', url, page: 1 }, { req: mockReq('POST', '8.8.8.1') });
    const r2 = await callRelay({ mode: 'lista', url, page: 1 }, { req: mockReq('POST', '8.8.8.2') });
    assert.equal(r1.body.ok, true);
    assert.equal(r2.body.ok, true);
    assert.equal(calls, 1, `fetch calls=${calls}`);
  } finally {
    globalThis.fetch = origFetch;
  }
});

await test('relay fetch directo con 403 Cloudflare → ok:false yaencontre_cf', async () => {
  resetYaencontreRelayState();
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('Forbidden', { status: 403 });
  try {
    const res = await callRelay({
      mode: 'lista',
      url: 'https://www.yaencontre.com/venta/pisos/barcelona/e-particulares',
      page: 3,
    }, { req: mockReq('POST', '8.8.8.3') });
    assert.equal(res.body.ok, false);
    assert.equal(res.body.error, 'yaencontre_cf');
  } finally {
    globalThis.fetch = origFetch;
  }
});

console.log(`\n${passed} tests OK`);
