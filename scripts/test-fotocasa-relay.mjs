#!/usr/bin/env node
/**
 * Tests OFFLINE del relay de descubrimiento de Fotocasa
 * (api/_fotocasa-relay.js) + parser de fichas de import-particular.
 * No pega a la red.
 *
 * Uso: node scripts/test-fotocasa-relay.mjs
 */
import {
  parseFotocasaListingHtml,
  buildListUrl,
  isFotocasaListUrl,
  isFotocasaDetailUrl,
  isParticularFromHtml,
  fotocasaListFallbackUrls,
  handleFotocasaRelay,
  resetFotocasaRelayState,
} from '../api/_fotocasa-relay.js';
import { parseFromHtml } from '../api/import-particular.js';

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

function estate({
  id,
  price,
  location,
  neighborhood = "L'Antiga Esquerra de l'Eixample",
  municipality = ' Barcelona Capital',
  professional = false,
  detailPath = '',
  buildingType = 'Flat',
  buildingSubtype = 'Flat',
}) {
  return {
    id,
    price: typeof price === 'number' ? `${price} €` : price,
    rawPrice: typeof price === 'number' ? price : undefined,
    location,
    clientTypeId: professional ? 3 : 1,
    buildingType,
    buildingSubtype,
    address: {
      district: 'Eixample',
      neighborhood,
      municipality,
    },
    detail: {
      'es-ES': detailPath || `/es/comprar/vivienda/barcelona-capital/foo/${id}/d?from=pl`,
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
    .map((x) => `<a href="${(x.detail && x.detail['es-ES']) || `/es/comprar/vivienda/barcelona-capital/x/${x.id}/d`}">card</a>`)
    .join('\n');
  return `<html><head><title>particulares</title></head><body>
<script type="application/json">${JSON.stringify(payload)}</script>
${hrefs}
</body></html>`;
}

const LIST_URL = 'https://www.fotocasa.es/es/comprar/viviendas/particulares/barcelona-capital/todas-las-zonas/pl';
const LIST_LOCALES_VENTA = 'https://www.fotocasa.es/es/comprar/locales/barcelona-capital/todas-las-zonas/l';
const LIST_VIVIENDAS_ALQUILER = 'https://www.fotocasa.es/es/alquiler/viviendas/barcelona-capital/todas-las-zonas/pl';
const LIST_LOCALES_ALQUILER = 'https://www.fotocasa.es/es/alquiler/locales/barcelona-capital/todas-las-zonas/l';
const DETAIL_URL = 'https://www.fotocasa.es/es/comprar/vivienda/barcelona-capital/calefaccion-ascensor/191464614/d';
const DETAIL_LOCAL_ALQUILER = 'https://www.fotocasa.es/es/alquiler/local-comercial/barcelona-capital/aire-acondicionado-calefaccion-amueblado-internet/190587223/d';

const fifteen = Array.from({ length: 15 }, (_, i) => estate({
  id: 191000000 + i,
  price: 100000 + i * 1000,
  location: `Carrer Test ${i}, Eixample`,
}));

const agencies = [
  estate({ id: 190805042, price: 645000, location: 'Agencia', neighborhood: 'Dreta', municipality: 'Barcelona', professional: true }),
];

console.log('== 1. URLs y paginación por path /pl/N ==');
ok(isFotocasaListUrl(LIST_URL), 'list url particulares /pl es válida');
ok(isFotocasaListUrl(`${LIST_URL}/2`), 'list url con página en path es válida');
ok(isFotocasaListUrl(LIST_LOCALES_VENTA), 'locales venta /l es válida');
ok(isFotocasaListUrl(LIST_LOCALES_VENTA.replace(/\/l$/, '/pl')), 'locales venta /pl es válida');
ok(isFotocasaListUrl(LIST_VIVIENDAS_ALQUILER), 'viviendas alquiler /pl es válida');
ok(isFotocasaListUrl(LIST_VIVIENDAS_ALQUILER.replace(/\/pl$/, '/l')), 'viviendas alquiler /l es válida');
ok(isFotocasaListUrl(LIST_LOCALES_ALQUILER), 'locales alquiler /l es válida');
ok(isFotocasaListUrl(LIST_LOCALES_ALQUILER.replace(/\/l$/, '/pl')), 'locales alquiler /pl es válida');
ok(isFotocasaDetailUrl(DETAIL_URL), 'detail url /d es válida');
ok(isFotocasaDetailUrl(DETAIL_LOCAL_ALQUILER), 'detail local-comercial alquiler es válida');
ok(!isFotocasaDetailUrl('https://www.fotocasa.es/es/comprar/vivienda/barcelona-capital/x/abc/d'), 'detail id no numérico rechazado');
ok(!isFotocasaListUrl(DETAIL_URL), 'detail no es list');
ok(!isFotocasaDetailUrl(LIST_URL), 'list no es detail');
ok(!isFotocasaListUrl('https://evil.example/es/comprar/viviendas/x'), 'rechaza host ajeno');
ok(!isFotocasaListUrl('https://www.fotocasa.es/es/comprar/viviendas/barcelona-capital/todas-las-zonas'), 'list sin pl/l rechazado');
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
  const fb1 = fotocasaListFallbackUrls('https://www.fotocasa.es/es/comprar/locales/barcelona-capital/todas-las-zonas/pl');
  ok(
    fb1.includes('https://www.fotocasa.es/es/comprar/locales/barcelona-capital/todas-las-zonas/l'),
    'fallback /locales/.../pl -> /l',
    fb1.join(' | '),
  );
  ok(
    fb1.includes('https://www.fotocasa.es/es/comprar/locales/particulares/barcelona-capital/todas-las-zonas/pl'),
    'fallback /locales/.../pl -> /locales/particulares/.../pl',
    fb1.join(' | '),
  );
  const fb2 = fotocasaListFallbackUrls('https://www.fotocasa.es/es/alquiler/locales/barcelona-capital/todas-las-zonas/l');
  ok(
    fb2.includes('https://www.fotocasa.es/es/alquiler/locales/particulares/barcelona-capital/todas-las-zonas/pl'),
    'fallback /locales/.../l -> /locales/particulares/.../pl',
    fb2.join(' | '),
  );

console.log('== 2. Parser: solo particulares del JSON, no agencias (viviendas venta) ==');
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
  ok(parsed.urls[0].tipo === 'piso', 'tipo piso en vivienda', parsed.urls[0].tipo);
  ok(parsed.urls[0].operacion === 'venta', 'operacion venta', parsed.urls[0].operacion);
  ok(parsed.urls[0].particular === true, 'particular true (clientTypeId 1)', String(parsed.urls[0].particular));
}

console.log('== 3. Parser: locales venta y alquiler ==');
{
  const locales = [
    estate({
      id: 191276141,
      price: 500000,
      location: "Carrer Paris, L'Antiga Esquerra",
      professional: false,
      buildingType: 'Business',
      buildingSubtype: undefined,
      detailPath: '/es/comprar/local-comercial/barcelona-capital/no-amueblado/191276141/d',
    }),
  ];
  const parsed = parseFotocasaListingHtml(listingHtml({ reales: locales }));
  ok(parsed.urls[0].tipo === 'local', 'tipo local por URL', parsed.urls[0].tipo);
  ok(parsed.urls[0].operacion === 'venta', 'operacion venta', parsed.urls[0].operacion);
  ok(parsed.urls[0].particular === true, 'particular true', String(parsed.urls[0].particular));

  const alquilerLocales = [
    estate({
      id: 190587223,
      price: 990,
      location: 'Carrer Mir Geribert 8, Hostafrancs',
      buildingType: 'Business',
      buildingSubtype: undefined,
      detailPath: '/es/alquiler/local-comercial/barcelona-capital/aire-acondicionado/190587223/d?from=pl',
    }),
    estate({
      id: 190670268,
      price: 3300,
      location: 'Ronda General Mitre, El Putget',
      professional: true,
      buildingType: 'Business',
      buildingSubtype: undefined,
      detailPath: '/es/alquiler/local-comercial/barcelona-capital/aire-acondicionado-no-amueblado/190670268/d',
    }),
  ];
  const parsedAlq = parseFotocasaListingHtml(listingHtml({ reales: alquilerLocales }));
  ok(parsedAlq.urls.length === 2, 'dos locales alquiler', `${parsedAlq.urls.length}`);
  ok(parsedAlq.urls.every((u) => u.tipo === 'local'), 'todos tipo local');
  ok(parsedAlq.urls.every((u) => u.operacion === 'alquiler'), 'todos operacion alquiler');
  ok(parsedAlq.urls[0].particular === true, 'particular true en local alquiler');
  ok(parsedAlq.urls[1].particular === false, 'particular false si clientTypeId 3', String(parsedAlq.urls[1].particular));
}

console.log('== 4. Parser: viviendas alquiler ==');
{
  const alq = [
    estate({
      id: 191249882,
      price: 1047,
      location: 'Pg. Pompeu Fabra 2, La Salut',
      detailPath: '/es/alquiler/vivienda/barcelona-capital/aire-acondicionado/191249882/d?from=pl',
    }),
  ];
  const parsed = parseFotocasaListingHtml(listingHtml({ reales: alq }));
  ok(parsed.urls[0].tipo === 'piso', 'tipo piso en alquiler', parsed.urls[0].tipo);
  ok(parsed.urls[0].operacion === 'alquiler', 'operacion alquiler', parsed.urls[0].operacion);
  ok(parsed.urls[0].particular === true, 'particular true en piso alquiler');
}

console.log('== 5. Parser: fallback href si no hay JSON ==');
{
  const html = `<html><a href="/es/comprar/vivienda/badalona/x/188888888/d?from=pl">a</a>
    <a href="/es/comprar/vivienda/badalona/x/188888888/d?multimedia=image">dup</a>
    <a href="/es/comprar/vivienda/badalona/y/199999999/d">b</a>
    <a href="/es/alquiler/local-comercial/badalona/no-amueblado/177777777/d">c</a></html>`;
  const parsed = parseFotocasaListingHtml(html);
  ok(parsed.urls.length === 3, 'dedup por id en fallback href (vivienda + local)', `${parsed.urls.length}`);
  ok(parsed.urls.some((u) => u.url.includes('188888888')), 'incluye 188888888');
  const local = parsed.urls.find((u) => u.url.includes('177777777'));
  ok(local && local.tipo === 'local' && local.operacion === 'alquiler', 'local alquiler en fallback href');
  ok(parsed.urls.every((u) => typeof u.particular === 'boolean'), 'particular booleano en fallback');
}

console.log('== 6. nextPage ==');
{
  const full = parseFotocasaListingHtml(listingHtml({ pageNumber: 1, reales: fifteen }));
  ok(full.nextPage == null, 'el módulo de particulares no pagina => nextPage null', String(full.nextPage));
  const last = parseFotocasaListingHtml(listingHtml({ pageNumber: 23, reales: fifteen.slice(0, 4) }));
  ok(last.nextPage == null, 'página corta => nextPage null', String(last.nextPage));
}

console.log('== 7. Handler lista / ficha / errores (fetch mock) ==');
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
  ok(lista.body.urls.every((u) => 'tipo' in u && 'operacion' in u && 'particular' in u), 'cada item trae tipo/operacion/particular');

  // html ya descargado: no hace fetch
  resetFotocasaRelayState();
  let htmlFetches = 0;
  globalThis.fetch = async () => { htmlFetches += 1; return jsonResponse(200, 'no'); };
  const viaHtml = await call({ mode: 'lista', url: LIST_LOCALES_ALQUILER, html: listingHtml({ reales: fifteen.slice(0, 2) }) });
  ok(viaHtml.statusCode === 200 && htmlFetches === 0, 'mode lista con html no hace fetch', `${htmlFetches}`);
  ok(viaHtml.body.urls.length === 2, 'urls desde html inyectado', `${viaHtml.body.urls?.length}`);

  // listado locales alquiler /l
  resetFotocasaRelayState();
  const localesAlq = Array.from({ length: 3 }, (_, i) => estate({
    id: 190587220 + i,
    price: 990 + i * 100,
    location: `Local ${i}`,
    buildingType: 'Business',
    buildingSubtype: undefined,
    detailPath: `/es/alquiler/local-comercial/barcelona-capital/x/${190587220 + i}/d?from=pl`,
  }));
  globalThis.fetch = async (url) => jsonResponse(200, listingHtml({ reales: localesAlq, pageNumber: 1 }), String(url));
  const localList = await call({ mode: 'lista', url: LIST_LOCALES_ALQUILER, page: 1 });
  ok(localList.statusCode === 200 && localList.body.urls.length === 3, 'lista locales alquiler 200');
  ok(localList.body.urls.every((u) => u.tipo === 'local' && u.operacion === 'alquiler' && u.particular === true), 'items locales alquiler particulares');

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

  // /locales/.../pl da 404 -> el handler prueba /l y devuelve ok
  resetFotocasaRelayState();
  const tried = [];
  globalThis.fetch = async (url) => {
    tried.push(String(url));
    if (/\/pl$/.test(String(url))) return jsonResponse(404, 'missing', String(url));
    return jsonResponse(200, listingHtml({ reales: fifteen.slice(0, 2) }), String(url));
  };
  const fbRes = await call({ mode: 'lista', url: 'https://www.fotocasa.es/es/comprar/locales/barcelona-capital/todas-las-zonas/pl', page: 1 });
  ok(fbRes.statusCode === 200 && fbRes.body?.ok === true, 'fallback 404 /pl -> /l da 200', `${fbRes.statusCode}`);
  ok(tried.length === 2 && tried[1].endsWith('/todas-las-zonas/l'), 'reintenta con /l', tried.join(' | '));

  const badMode = await call({ mode: 'otro', url: LIST_URL });
  ok(badMode.statusCode === 400, 'mode inválido => 400');

  resetFotocasaRelayState();
  globalThis.fetch = async () => jsonResponse(200, `<html>${'x'.repeat(8000)}<meta property="og:title" content="Piso en prueba | fotocasa"><script type="application/ld+json">{"@type":"Product","name":"Piso"}</script></html>`, DETAIL_URL);
  const ficha = await call({ mode: 'ficha', url: DETAIL_URL });
  ok(ficha.statusCode === 200 && ficha.body?.ok === true, 'ficha 200 ok');
  ok(ficha.body?.data && typeof ficha.body.data === 'object', 'ficha trae data');
  ok(ficha.body.data.fuente === 'fotocasa' || ficha.body.data.url?.includes('fotocasa'), 'data de fotocasa');

  console.log('== 8. Rate limit 30/min por IP ==');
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

  console.log('== 9. Cache 5 min: segunda llamada no refetch ==');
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

console.log('== 10. parseFromHtml fotocasa: locales / alquiler / particular / telefono_via ==');
{
  function detailHtml({ id, clientTypeId, particularBlock, phone, buildingType, salaryTitle }) {
    const listing = {
      id,
      price: 990,
      buildingType,
      buildingSubtype: null,
      clientTypeId,
      phone,
      contactName: 'Yugen',
      address: {
        district: 'Sants - Montjuïc',
        neighborhood: 'Hostafrancs',
        municipality: 'Barcelona',
      },
      features: { surface: 70, bathrooms: 1, rooms: 0 },
      descriptions: { 'es-ES': 'Local comercial en alquiler, descripción suficientemente larga para el parser.' },
    };
    const json = JSON.stringify({ listing });
    const badge = particularBlock
      ? '<span class="re-FormContactDetailAside-particularName"><span class="re-FormContactDetailAside-particularLabel">particular: </span>Anuncio Particular</span>'
      : '<ul class="re-FormContactDetail-referenceAlias"><li>Ref 1</li></ul>';
    return `<html><head><title>${salaryTitle || 'Local'} | fotocasa</title></head><body>
${'x'.repeat(6000)}
<script>window.__X = ${json};</script>
<aside class="re-FormContactDetailAside">${badge}</aside>
<div>Anuncio Particular</div>
</body></html>`;
  }

  const localPartHtml = detailHtml({ id: 190587223, clientTypeId: 1, particularBlock: true, phone: '+34614668672', buildingType: 'Business' });
  const p1 = parseFromHtml(localPartHtml, 'fotocasa', DETAIL_LOCAL_ALQUILER);
  ok(p1.tipo_operacion === 'alquiler', 'tipo_operacion alquiler por URL', p1.tipo_operacion);
  ok(p1.tipo_inmueble === 'local', 'tipo_inmueble local', p1.tipo_inmueble);
  ok(p1.publicado_por === 'particular', 'publicado_por particular', p1.publicado_por);
  ok(p1.telefono === '+34614668672', 'telefono', p1.telefono);
  ok(p1.telefono_via === 'html-json', 'telefono_via html-json', p1.telefono_via);
  ok(/^Local de alquiler/.test(p1.titulo), 'título Local de alquiler', p1.titulo);

  const localProHtml = detailHtml({ id: 190670268, clientTypeId: 3, particularBlock: false, phone: '+34606844470', buildingType: 'Business' });
  const p2 = parseFromHtml(localProHtml, 'fotocasa', 'https://www.fotocasa.es/es/alquiler/local-comercial/barcelona-capital/x/190670268/d');
  ok(p2.publicado_por === 'agencia', 'publicado_por agencia si no hay aviso particular', p2.publicado_por);
  ok(p2.particular === false, 'particular=false en agencia', p2.particular);
  ok(p1.particular === true && p1.tipo === 'local' && p1.operacion === 'alquiler', 'alias contrato ficha (tipo/operacion/particular)', `${p1.tipo}/${p1.operacion}/${p1.particular}`);
  ok(p2.tipo_inmueble === 'local' && p2.tipo_operacion === 'alquiler', 'local alquiler', `${p2.tipo_inmueble}/${p2.tipo_operacion}`);

  const vivVentaHtml = detailHtml({ id: 191464614, clientTypeId: 1, particularBlock: true, phone: '+34600000000', buildingType: 'Flat' });
  const p3 = parseFromHtml(vivVentaHtml, 'fotocasa', DETAIL_URL);
  ok(p3.tipo_operacion === 'venta', 'vivienda venta', p3.tipo_operacion);
  ok(p3.tipo_inmueble === 'piso', 'vivienda piso', p3.tipo_inmueble);
  ok(p3.publicado_por === 'particular', 'vivienda particular', p3.publicado_por);

  ok(isParticularFromHtml('<span class="re-FormContactDetailAside-particularName"><span class="re-FormContactDetailAside-particularLabel">particular: </span>Anuncio Particular</span>') === true, 'isParticularFromHtml bloque visible');
  ok(isParticularFromHtml('<div>ADVERTISER_PARTICULAR":"Anunciante particular</div><div>DEFAULT_PRIVATE_ADVERT":"Anuncio Particular"</div>') === false, 'isParticularFromHtml ignora diccionario i18n');
}

if (failures) {
  console.error(`[test-fotocasa-relay] FALLOS: ${failures}/${checks}`);
  process.exit(1);
}
console.log(`[test-fotocasa-relay] OK ${checks} checks`);
