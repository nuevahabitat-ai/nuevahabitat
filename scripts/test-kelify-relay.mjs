#!/usr/bin/env node
/**
 * Prueba del relay de Kelify del panel (api/_kelify-relay.js) contra
 * kelify.com REAL (desde esta maquina NO hay bloqueo del WAF; el VPS del
 * captador si lo tiene, por eso existe el relay).
 *
 * Comprueba:
 *   1. mode "lista" page 1 y 2 -> URLs absolutas, sin duplicados entre paginas.
 *   2. mode "ficha" de 3 anuncios reales -> precio, m2, hab, banos, barrio,
 *      municipio, ascensor; telefono vacio y paywall true (sin sesion).
 *   3. El nombre de contacto es solo el nombre ("Victoria"), no "Particular",
 *      "Primera Vez" ni "Terminos de Servicio".
 *   4. Un login con contrasena inventada NO rompe el endpoint: sigue
 *      devolviendo la ficha en anonimo con paywall true.
 *
 * Uso: node scripts/test-kelify-relay.mjs
 * Salida: 0 si todo pasa, 1 si algo falla.
 */
import handler from '../api/_kelify-relay.js';
import { loginKelify } from '../api/_kelify-relay.js';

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

async function call(payload) {
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: payload }, res);
  return res;
}

const NOMBRES_PROHIBIDOS = /particular|primera\s+vez|t[eé]rminos|servicio|contactar|registrate|reg[ií]strate/i;

console.log('== 1. mode "lista" (barcelona page 1 y 2) ==');
const l1 = await call({ mode: 'lista', city: 'barcelona', page: 1 });
const l2 = await call({ mode: 'lista', city: 'barcelona', page: 2 });
console.log(`  HTTP ${l1.statusCode} | listings page1=${l1.body?.listings?.length} page2=${l2.body?.listings?.length}`);

ok(l1.statusCode === 200 && l1.body?.ok === true, 'lista page1 responde 200 ok');
ok(l2.statusCode === 200 && l2.body?.ok === true, 'lista page2 responde 200 ok');

const p1 = l1.body?.listings || [];
const p2 = l2.body?.listings || [];

ok(p1.length > 0, 'lista page1 devuelve anuncios', `${p1.length}`);
ok(p2.length > 0, 'lista page2 devuelve anuncios', `${p2.length}`);
ok(
  p1.every(l => typeof l.url === 'string' && l.url.startsWith('https://www.kelify.com/')),
  'todas las URL de page1 son absolutas con host www.kelify.com',
);
ok(
  p2.every(l => typeof l.url === 'string' && l.url.startsWith('https://www.kelify.com/')),
  'todas las URL de page2 son absolutas con host www.kelify.com',
);

const u1 = new Set(p1.map(l => l.url));
const u2 = new Set(p2.map(l => l.url));
ok(u1.size === p1.length, 'page1 no tiene URL repetidas');
ok(u2.size === p2.length, 'page2 no tiene URL repetidas');
const compartidas = [...u1].filter(u => u2.has(u));
ok(compartidas.length === 0, 'page1 y page2 no comparten anuncios', `compartidas=${compartidas.length}`);

ok(
  p1.every(l => typeof l.cardText === 'string' && l.cardText.includes('€')),
  'cardText trae el precio en texto plano',
);
ok(
  p1.every(l => /\d+\s*hab/.test(l.cardText) && /\d+\s*ba\b/.test(l.cardText) && /\d+\s*m²/.test(l.cardText)),
  'cardText trae hab/ba/m2 en texto plano',
);
ok(
  p1.every(l => typeof l.precio === 'number' && l.precio > 0),
  'precio es numero en todas las tarjetas',
);
ok(
  p1.every(l => typeof l.m2 === 'number' && l.m2 > 0),
  'm2 es numero en todas las tarjetas',
);
ok(
  p1.every(l => typeof l.habitaciones === 'number' && typeof l.banos === 'number'),
  'habitaciones y banos son numeros en todas las tarjetas',
);
ok(
  p1.every(l => typeof l.publicado === 'string' && l.publicado.endsWith('Z')),
  'publicado es ISO en todas las tarjetas',
);

console.log('\n  Muestra de tarjeta (page1[0]):');
console.log(`    cardText : ${p1[0]?.cardText}`);
console.log(`    precio=${p1[0]?.precio} m2=${p1[0]?.m2} hab=${p1[0]?.habitaciones} banos=${p1[0]?.banos} publicado=${p1[0]?.publicado}`);
console.log(`    url      : ${p1[0]?.url}`);

console.log('\n== 2 y 3. mode "ficha" (3 anuncios reales) ==');
const fichas = p1.slice(0, 3).map(l => l.url);
if (fichas.length < 3) {
  ok(false, 'hay al menos 3 anuncios en la lista para probar', `solo ${fichas.length}`);
}

for (const url of fichas) {
  const f = await call({ mode: 'ficha', url });
  const d = f.body?.data;
  console.log(`\n  --- ${url.replace('https://www.kelify.com', '')}`);
  console.log(`      HTTP ${f.statusCode} | titulo="${d?.titulo}"`);
  console.log(`      precio=${d?.precio} m2=${d?.m2} hab=${d?.habitaciones} banos=${d?.banos}`);
  console.log(`      barrio="${d?.barrio}" distrito="${d?.distrito}" municipio="${d?.municipio}"`);
  console.log(`      planta="${d?.planta}" ascensor=${d?.ascensor} exterior=${d?.exterior}`);
  console.log(`      contacto_nombre="${d?.contacto_nombre}" telefono="${d?.telefono}" paywall=${d?.paywall}`);
  console.log(`      direccion="${d?.direccion}"`);
  console.log(`      publicado=${d?.publicado} tipo=${d?.tipo}`);
  console.log(`      descripcion="${String(d?.descripcion || '').slice(0, 160)}…"`);

  ok(f.statusCode === 200 && f.body?.ok === true, 'ficha responde 200 ok');
  ok(typeof d?.precio === 'number' && d.precio > 0, 'ficha trae precio', String(d?.precio));
  ok(typeof d?.m2 === 'number' && d.m2 > 0, 'ficha trae m2', String(d?.m2));
  ok(typeof d?.habitaciones === 'number', 'ficha trae habitaciones', String(d?.habitaciones));
  ok(typeof d?.banos === 'number', 'ficha trae banos', String(d?.banos));
  ok(Boolean(d?.barrio), 'ficha trae barrio', d?.barrio);
  ok(Boolean(d?.municipio), 'ficha trae municipio', d?.municipio);
  ok(typeof d?.ascensor === 'boolean', 'ficha trae ascensor (booleano)', String(d?.ascensor));
  ok(d?.telefono === '', 'ficha sin sesion: telefono vacio', JSON.stringify(d?.telefono));
  ok(d?.paywall === true, 'ficha sin sesion: paywall true', String(d?.paywall));
  ok(Boolean(d?.contacto_nombre), 'ficha trae contacto_nombre', d?.contacto_nombre);
  ok(
    !NOMBRES_PROHIBIDOS.test(String(d?.contacto_nombre || '')),
    'contacto_nombre es solo el nombre (no Particular/Primera Vez/Terminos)',
    d?.contacto_nombre,
  );
  ok(!/<[a-z]/i.test(String(d?.descripcion || '')), 'descripcion sin HTML');
}

console.log('\n== 4. login con contrasena inventada no rompe el endpoint ==');
const urlLogin = fichas[0];
const mal = await call({
  mode: 'ficha',
  url: urlLogin,
  email: 'noexiste@ejemplo-invalido.test',
  password: 'contrasena-inventada-123',
});
console.log(`  HTTP ${mal.statusCode} | ok=${mal.body?.ok} paywall=${mal.body?.data?.paywall} telefono="${mal.body?.data?.telefono}"`);
ok(mal.statusCode === 200 && mal.body?.ok === true, 'con login fallido la ficha sigue respondiendo 200 ok');
ok(mal.body?.data?.paywall === true, 'con login fallido sigue en anonimo con paywall true');
ok(mal.body?.data?.telefono === '', 'con login fallido telefono sigue vacio');
ok(Boolean(mal.body?.data?.precio), 'con login fallido la ficha trae precio', String(mal.body?.data?.precio));

const loginDirecto = await loginKelify('noexiste@ejemplo-invalido.test', 'contrasena-inventada-123');
console.log(`  login directo -> ok=${loginDirecto.ok} reason=${loginDirecto.reason || '-'}`);
ok(loginDirecto.ok === false, 'el login con contrasena inventada se rechaza');
ok(
  loginDirecto.reason === 'credenciales_invalidas',
  'el login con contrasena inventada se detecta como credenciales invalidas',
  loginDirecto.reason,
);

console.log('\n== 5. seguridad: solo kelify.com ==');
const fuera = await call({ mode: 'ficha', url: 'https://example.com/venta/pisos/barcelona/piso-en-x-AAAAAAAAAA' });
ok(fuera.statusCode === 400, 'URL de otro host devuelve 400', `HTTP ${fuera.statusCode}`);
const fueraLista = await call({ mode: 'lista', city: '../evil' });
ok(fueraLista.statusCode === 400, 'city con traversal devuelve 400', `HTTP ${fueraLista.statusCode}`);

console.log('\n== 6. mode "html" (HTML crudo para el captador del VPS) ==');
const htmlList = await call({ mode: 'html', url: 'https://www.kelify.com/venta/pisos/particulares/barcelona' });
console.log(`  HTTP ${htmlList.statusCode} | bytes=${String(htmlList.body?.html || '').length} session=${htmlList.body?.session} paywall=${htmlList.body?.paywall}`);
ok(htmlList.statusCode === 200 && htmlList.body?.ok === true, 'html responde 200 ok');
ok(typeof htmlList.body?.html === 'string' && htmlList.body.html.length > 10000, 'html devuelve el HTML de la pagina');
ok(String(htmlList.body?.html || '').includes('<!DOCTYPE html>'), 'el HTML empieza por DOCTYPE');
ok(String(htmlList.body?.html || '').includes('property-card-'), 'el HTML del listado trae las tarjetas');
ok(
  htmlList.body?.paywall === false,
  'el listado no se marca como paywall (el bloqueo de contacto es de la ficha)',
  String(htmlList.body?.paywall),
);
ok(htmlList.body?.session === false, 'sin credenciales no hay sesion');

const htmlFicha = await call({ mode: 'html', url: fichas[0] });
console.log(`  ficha HTTP ${htmlFicha.statusCode} | bytes=${String(htmlFicha.body?.html || '').length} paywall=${htmlFicha.body?.paywall}`);
ok(htmlFicha.statusCode === 200 && htmlFicha.body?.ok === true, 'html de ficha responde 200 ok');
ok(String(htmlFicha.body?.html || '').includes('property-contact'), 'el HTML de la ficha trae el bloque de contacto');

const htmlMal = await call({ mode: 'html', url: 'https://example.com/x' });
ok(htmlMal.statusCode === 400, 'html con host ajeno devuelve 400', `HTTP ${htmlMal.statusCode}`);

console.log(`\n== Resultado: ${checks - failures}/${checks} comprobaciones OK ==`);
if (failures) {
  console.error(`[test-kelify-relay] FALLOS: ${failures}`);
  process.exit(1);
}
console.log('[test-kelify-relay] OK');
process.exit(0);
