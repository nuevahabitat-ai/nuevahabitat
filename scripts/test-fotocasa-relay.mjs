#!/usr/bin/env node
/**
 * Tests OFFLINE del relay de descubrimiento de Fotocasa
 * (api/_fotocasa-relay.js). No pega a la red salvo si se pasa --live.
 *
 * Uso: node scripts/test-fotocasa-relay.mjs
 */
import {
  parseFotocasaListingHtml,
  buildListUrl,
  isFotocasaListUrl,
  isFotocasaDetailUrl,
  handleFotocasaRelay,
  resetFotocasaRelayState,
} from '../api/_fotocasa-relay.js';

let failures = 0;
let checks = 0;

function ok(cond, label, extra = '') {
  checks += 1;
  if (cond) {
    console.log(`  PASS  ${label}${extra ? ` -> ${extra}` : ''}`);
  } else {
    failures += 1;
    console.log(`  FAIL  ${label}${extra ? ` -> ${extra}` : ''}`);
  }
}

function mockRes() {
  const r = { statusCode: 0, body: null, headers: {} };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}

function mockReq(body, { ip = '127.0.0.1' } = {}) {
  return {
    method: 'POST',
    headers: { 'x-forwarded-for': ip, 'content-type': 'application/json' },
    body,
  };
}

async function call(payload, opts) {
  const res = mockRes();
  await handleFotocasaRelay(mockReq(payload, opts), res, payload);
  return res;
}

function estate({ id, price, location, neighborhood, municipality, professional = false }) {
  return {
    id,
    price: typeof price === 'number' ? `${price} €` : price,
    rawPrice: typeof price === 'number' ? price : undefined,
    location,
    clientTypeId: professional ? 3 : 1,
    address: {
      district: 'Eixample',
      neighborhood,
      municipality,
    },
    detail: {
      'es-ES': `/es/comprar/vivienda/barcelona-capital/foo/${id}/d?from=pl`,
    },
  };
}

function listingHtml({ pageNumber = 1, reales = [], agencies = [], extras = [] } = {}) {
  const payload = {
    initialSearch: {
      params: { pageNumber, isPrivates: true, pageType: 'searchPrivates' },
      result: {
        realEstates: reales,
        agencyRealEstates: agencies,
        resultsV2: {
          page: { number: pageNumber, size: 30 },
          totalItems: 15823,
          items: agencies.length ? agencies : extras,
        },
      },
    },
  };
  const hrefs = [...reales, ...agencies, ...extras]
    .map((x) => `<a href="/es/comprar/vivienda/barcelona-capital/x/${x.id}/d">card</a>`)
    .join('\n');
  return `<html><head><title>particulares</title></head><body>
<script type="application/json">${JSON.stringify(payload)}</script>
${hrefs}
</body></html>`;
}

const LIST_URL = 'https://www.fotocasa.es/es/comprar/viviendas/particulares/barcelona-capital/todas-las-zonas/pl';
const DETAIL_URL = 'https://www.fotocasa.es/es/comprar/vivienda/barcelona-capital/calefaccion-ascensor/191464614/d';

const fifteen = Array.from({ length: 15 }, (_, i) => estate({
  id: 191000000 + i,
  price: 100000 + i * 1000,
  location: `Carrer Test ${i}, Eixample`,
  neighborhood: "L'Antiga Esquerra de l'Eixample",
  municipality: ' Barcelona Capital',
}));

const agencies = [
  estate({ id: 190805042, price: 645000, location: 'Agencia', neighborhood: 'Dreta', municipality: 'Barcelona', professional: true }),
];

console.log('== 1. URLs y paginación por path /pl/N ==');
ok(isFotocasaListUrl(LIST_URL), 'list url particulares /pl es válida');
ok(isFotocasaListUrl(`${LIST_URL}/2`), 'list url con página en path es válida');
ok(isFotocasaDetailUrl(DETAIL_URL), 'detail url /d es válida');
ok(!isFotocasaListUrl(DETAIL_URL), 'detail no es list');
ok(!isFotocasaDetailUrl(LIST_URL), 'list no es detail');
ok(!isFotocasaListUrl('https://evil.example/es/comprar/viviendas/x'), 'rechaza host ajeno');
ok(
  buildListUrl(LIST_URL, 2) === `${LIST_URL}/2`,
  'page 2 se añade como /pl/2',
  buildListUrl(LIST_URL, 2),
);
ok(
  buildListUrl(`${LIST_URL}/5`, 3) === `${LIST_URL}/3`,
  'sustituye la página del path',
  buildListUrl(`${LIST_URL}/5`, 3),
);
ok(
  buildListUrl(LIST_URL, 1) === LIST_URL,
  'page 1 no añade segmento',
  buildListUrl(LIST_URL, 1),
);
ok(
  buildListUrl(`${LIST_URL}?page=2`, 2) === `${LIST_URL}/2`,
  'ignora ?page= y usa /pl/2 (Fotocasa ignora el query)',
  buildListUrl(`${LIST_URL}?page=2`, 2),
);

console.log('== 2. Parser: solo particulares del JSON, no agencias ==');
{
  const parsed = parseFotocasaListingHtml(listingHtml({
    reales: fifteen.slice(0, 2),
    agencies,
  }));
  ok(parsed.urls.length === 2, 'dos particulares', `${parsed.urls.length}`);
  ok(parsed.urls.every((u) => /\/19100000[01]\/d$/.test(u.url)), 'IDs de particulares');
  ok(!parsed.urls.some((u) => u.url.includes('190805042')), 'no cuela el anuncio de agencia');
  ok(parsed.urls[0].precio === 100000, 'precio numérico', String(parsed.urls[0].precio));
  ok(parsed.urls[0].zona.includes('Eixample') || parsed.urls[0].zona.includes('Antiga'), 'zona', parsed.urls[0].zona);
  ok(parsed.urls[0].municipio.includes('Barcelona'), 'municipio', parsed.urls[0].municipio);
  ok(parsed.urls[0].url.startsWith('https://www.fotocasa.es/es/comprar/vivienda/'), 'url absoluta de detalle');
  ok(!parsed.urls[0].url.includes('?'), 'sin query de galería');
}

console.log('== 3. Parser: fallback href si no hay JSON ==');
{
  const html = `<html><a href="/es/comprar/vivienda/badalona/x/188888888/d?from=pl">a</a>
    <a href="/es/comprar/vivienda/badalona/x/188888888/d?multimedia=image">dup</a>
    <a href="/es/comprar/vivienda/badalona/y/199999999/d">b</a></html>`;
  const parsed = parseFotocasaListingHtml(html);
  ok(parsed.urls.length === 2, 'dedup por id en fallback href', `${parsed.urls.length}`);
  ok(parsed.urls.some((u) => u.url.includes('188888888')), 'incluye 188888888');
}

console.log('== 4. nextPage ==');
{
  const full = parseFotocasaListingHtml(listingHtml({ pageNumber: 1, reales: fifteen }));
  ok(full.nextPage == null, 'el módulo de particulares no pagina => nextPage null', String(full.nextPage));
  const last = parseFotocasaListingHtml(listingHtml({ pageNumber: 23, reales: fifteen.slice(0, 4) }));
  ok(last.nextPage == null, 'página corta => nextPage null', String(last.nextPage));
}

console.log('== 5. Handler lista / ficha / errores (fetch mock) ==');
const origFetch = globalThis.fetch;

function jsonResponse(status, html, url) {
  return {
    ok: status >= 200 && status < 300,
    status,
    url: url || LIST_URL,
    text: async () => html,
  };
}

try {
  resetFotocasaRelayState();
  globalThis.fetch = async (url) => jsonResponse(200, listingHtml({ reales: fifteen }), String(url));

  const lista = await call({ mode: 'lista', url: LIST_URL, page: 1 });
  ok(lista.statusCode === 200 && lista.body?.ok === true, 'lista 200 ok');
  ok((lista.body?.urls || []).length >= 10, '>=10 urls', `${lista.body?.urls?.length}`);
  ok(lista.body?.nextPage == null, 'nextPage null (Fotocasa no pagina particulares)', String(lista.body?.nextPage));
  ok(
    lista.body.urls.every((u) => /\/es\/comprar\/vivienda\/.+\/\d+\/d$/.test(u.url)),
    'todas las urls son detalle /d',
  );

  const fetched = [];
  globalThis.fetch = async (url) => {
    fetched.push(String(url));
    return jsonResponse(200, listingHtml({ pageNumber: 2, reales: fifteen }), String(url));
  };
  resetFotocasaRelayState();
  const p2 = await call({ mode: 'lista', url: LIST_URL, page: 2 });
  ok(fetched.length === 1, 'máximo 1 request por llamada', `${fetched.length}`);
  ok(fetched[0].endsWith('/pl/2') && !fetched[0].includes('page='), 'fetch usa /pl/2', fetched[0]);
  ok(p2.body?.nextPage == null, 'page 2 también nextPage null', String(p2.body?.nextPage));

  globalThis.fetch = async () => jsonResponse(403, 'blocked');
  resetFotocasaRelayState();
  const blocked = await call({ mode: 'lista', url: LIST_URL, page: 1 });
  ok(blocked.body?.ok === false && blocked.body?.error === 'fotocasa_403', '403 => fotocasa_403', blocked.body?.error);
  const tooMany = await (async () => {
    globalThis.fetch = async () => jsonResponse(429, 'rate');
    resetFotocasaRelayState();
    return call({ mode: 'lista', url: LIST_URL, page: 1 });
  })();
  ok(tooMany.body?.error === 'fotocasa_403', '429 también fotocasa_403', tooMany.body?.error);

  globalThis.fetch = async () => jsonResponse(404, 'missing');
  resetFotocasaRelayState();
  const missing = await call({ mode: 'lista', url: LIST_URL.replace('barcelona-capital', 'municipio-inventado'), page: 1 });
  ok(missing.body?.ok === false && missing.body?.error === 'fotocasa_404', '404 de slug => fotocasa_404', missing.body?.error);

  const badHost = await call({ mode: 'lista', url: 'https://example.com/foo', page: 1 });
  ok(badHost.statusCode === 400 && badHost.body?.ok === false, 'host no fotocasa => 400');

  const badMode = await call({ mode: 'otro', url: LIST_URL });
  ok(badMode.statusCode === 400, 'mode inválido => 400');

  resetFotocasaRelayState();
  globalThis.fetch = async () => jsonResponse(200, `<html>${'x'.repeat(8000)}<meta property="og:title" content="Piso en prueba | fotocasa"><script type="application/ld+json">{"@type":"Product","name":"Piso"}</script></html>`, DETAIL_URL);
  const ficha = await call({ mode: 'ficha', url: DETAIL_URL });
  ok(ficha.statusCode === 200 && ficha.body?.ok === true, 'ficha 200 ok');
  ok(ficha.body?.data && typeof ficha.body.data === 'object', 'ficha trae data');
  ok(ficha.body.data.fuente === 'fotocasa' || ficha.body.data.url?.includes('fotocasa'), 'data de fotocasa');

  console.log('== 6. Rate limit 30/min por IP ==');
  resetFotocasaRelayState();
  let fetches = 0;
  globalThis.fetch = async (url) => {
    fetches += 1;
    return jsonResponse(200, listingHtml({ reales: fifteen.slice(0, 2) }), String(url));
  };
  let limited = null;
  for (let i = 0; i < 31; i++) {
    const r = await call({ mode: 'lista', url: LIST_URL, page: 1 }, { ip: '203.0.113.9' });
    if (r.statusCode === 429 || r.body?.error === 'rate_limit') limited = r;
  }
  ok(limited != null, 'la request 31 desde la misma IP se limita');
  ok(fetches <= 30, 'el rate limit no dispara fetch extra', `${fetches}`);

  console.log('== 7. Cache 5 min: segunda llamada no refetch ==');
  resetFotocasaRelayState();
  fetches = 0;
  globalThis.fetch = async (url) => {
    fetches += 1;
    return jsonResponse(200, listingHtml({ reales: fifteen.slice(0, 2) }), String(url));
  };
  const c1 = await call({ mode: 'lista', url: LIST_URL, page: 1 }, { ip: '203.0.113.10' });
  const c2 = await call({ mode: 'lista', url: LIST_URL, page: 1 }, { ip: '203.0.113.10' });
  ok(c1.body?.ok && c2.body?.ok, 'ambas cache hits/ok');
  ok(fetches === 1, 'segunda lista usa cache', `${fetches}`);
} finally {
  globalThis.fetch = origFetch;
}

if (failures) {
  console.error(`[test-fotocasa-relay] FALLOS: ${failures}/${checks}`);
  process.exit(1);
}
console.log(`[test-fotocasa-relay] OK ${checks} checks`);
