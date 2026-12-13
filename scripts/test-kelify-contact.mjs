#!/usr/bin/env node
/**
 * Test OFFLINE del teléfono real de Kelify (api/_kelify-relay.js).
 *
 * Con sesión iniciada, la ficha de un particular NO trae el teléfono en el
 * HTML: hay un botón "Ver teléfono" (evento LiveView, no descargable) y un
 * enlace "/out/..." que redirige a WhatsApp. Ese enlace sí lleva el número
 * (https://api.whatsapp.com/send/?phone=34612400795&text=...).
 *
 * Aquí se comprueba, SIN red:
 *   1. Se localiza el enlace /out/ de WhatsApp (y no el de "Encontrado en X").
 *   2. Del redireccionado se extrae el teléfono en formato +34XXXXXXXXX.
 *   3. Se inyecta como <a href="tel:..."> (lo que busca el scraper del
 *      captador con 'a[href^="tel:"]').
 *   4. La inyección es idempotente y no pisa un teléfono ya presente.
 *
 * Uso: node scripts/test-kelify-contact.mjs
 * Salida: 0 si todo pasa, 1 si algo falla.
 */
import {
  findKelifyWhatsappHref,
  findKelifyOutboundHref,
  parseKelifyRevealedPhone,
  phoneFromWhatsappUrl,
  injectKelifyPhone,
} from '../api/_kelify-relay.js';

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

/** Ficha real (recortada): botón "Ver teléfono" + enlace /out/ de WhatsApp. */
const FICHA_PARTICULAR = `
<div id="property-contact-section-1155625156" class="mb-4">
  <div id="property-contact-identity-1155625156">
    <span class="block font-semibold">Miguel</span>
    <span class="truncate">Particular</span>
  </div>
  <p id="property-contact-attribution-1155625156">
    Encontrado en
    <a href="/out/R8wPQx0Wr4eyTBzUH-DVdvf782qquKPbCvgSP5yakeDqxlViMUiKvatbB2NS85IxkJ"
       data-pdp-outbound-destination="fotocasa"
       data-pdp-outbound-link-type="source_attribution">Fotocasa</a>
  </p>
  <div class="flex items-center gap-2">
    <button class="btn btn-primary" id="property-reveal-phone-1155625156" type="button"
      phx-click="reveal_phone" data-pdp-outbound-destination="phone">
      <span class="hero-phone"></span><span class="font-semibold">Ver teléfono</span>
    </button>
    <a href="/out/fwvU0e1e8OIW5-bY-V-Z53q5Kmbcc-ILXC4Lm2G5l7PFTjNpC-DzKhMkg6LQgfyWbXgZUVsovwMkYe4_"
       class="btn" rel="noopener noreferrer nofollow" target="_blank"
       data-rum-target="property:contact_whatsapp"
       data-pdp-outbound-destination="whatsapp"
       data-pdp-outbound-link-type="contact">WhatsApp</a>
  </div>
</div>`;

/** Ficha sin sesión: solo el paywall, ningún enlace /out/. */
const FICHA_ANONIMA = `
<div id="property-contact-section-1155625156">
  <span class="block font-semibold">Miguel</span>
  <span class="truncate">Particular</span>
  <p id="property-contact-register-1155625156">Regístrate gratis para ver los datos de contacto</p>
</div>`;

console.log('== 1. localizar el enlace /out/ de WhatsApp ==');
const href = findKelifyWhatsappHref(FICHA_PARTICULAR);
ok(href.startsWith('/out/'), 'encuentra un enlace /out/', href.slice(0, 40));
ok(
  href.startsWith('/out/fwvU0e1e8OIW5'),
  'es el de WhatsApp, NO el de la atribución (Fotocasa)'
);
ok(findKelifyWhatsappHref(FICHA_ANONIMA) === '', 'sin sesión no hay enlace /out/');
ok(findKelifyWhatsappHref('') === '', 'HTML vacío no rompe');
ok(findKelifyWhatsappHref('<a href="/otra-cosa">x</a>') === '', 'ignora enlaces que no son /out/');

console.log('== 2. extraer el teléfono de la URL de WhatsApp ==');
ok(
  phoneFromWhatsappUrl('https://api.whatsapp.com/send/?phone=34612400795&text=Hola%21&type=phone_number')
    === '+34612400795',
  'URL de WhatsApp con phone=34612400795'
);
ok(
  phoneFromWhatsappUrl('https://wa.me/34612400795?text=Hola') === '+34612400795',
  'URL corta wa.me'
);
ok(
  phoneFromWhatsappUrl('https://api.whatsapp.com/send/?phone=612400795') === '+34612400795',
  'teléfono sin prefijo 34'
);
ok(
  phoneFromWhatsappUrl('https://api.whatsapp.com/send/?phone=+34612400795') === '+34612400795',
  'teléfono con + delante'
);
ok(phoneFromWhatsappUrl('https://api.whatsapp.com/send/?text=Hola') === '', 'sin phone no inventa nada');
ok(phoneFromWhatsappUrl('') === '', 'URL vacía no rompe');
ok(phoneFromWhatsappUrl('https://api.whatsapp.com/send/?phone=123') === '', 'número demasiado corto');

const FICHA_REVELADA = `
<div id="property-contact-section-99">
  <button class="btn btn-primary" id="property-reveal-phone-99" type="button">
    <span class="hero-phone"></span><span class="font-semibold">+34687947523</span>
  </button>
</div>`;

console.log('== 2b. teléfono ya revelado en el botón (post-clic Playwright) ==');
ok(parseKelifyRevealedPhone(FICHA_REVELADA) === '+34687947523', 'lee +34 del botón revelado');
ok(parseKelifyRevealedPhone(FICHA_PARTICULAR) === '', 'sin revelar no inventa');

console.log('== 2c. enlace /out/ a Fotocasa (atribución) ==');
const fcHref = findKelifyOutboundHref(FICHA_PARTICULAR, 'fotocasa');
ok(fcHref.startsWith('/out/'), 'encuentra out fotocasa', fcHref.slice(0, 24));
ok(findKelifyOutboundHref(FICHA_ANONIMA, 'fotocasa') === '', 'anon sin out fotocasa');

const FICHA_IDEALISTA = `
<a href="/out/idealistaTest123" class="btn btn-primary"
   data-pdp-outbound-destination="idealista" data-pdp-outbound-link-type="contact">
   Contactar por idealista</a>`;
ok(
  findKelifyOutboundHref(FICHA_IDEALISTA, 'idealista') === '/out/idealistaTest123',
  'botón Contactar por idealista → /out/',
);

console.log('== 3. inyectar el teléfono como tel: (lo que busca el captador) ==');
const conTel = injectKelifyPhone(FICHA_PARTICULAR, '+34612400795');
ok(/<a[^>]+href="tel:\+34612400795"/i.test(conTel), 'aparece un <a href="tel:+34612400795">');
ok(!/property-reveal-phone/i.test(conTel), 'el botón "Ver teléfono" se sustituye');
ok(/Ver teléfono/.test(FICHA_PARTICULAR), 'el botón original sigue intacto (no se muta la entrada)');
ok(
  (conTel.match(/href="tel:/gi) || []).length === 1,
  'no se duplica el enlace',
  String((conTel.match(/href="tel:/gi) || []).length)
);
ok(injectKelifyPhone(conTel, '+34612400795') === conTel, 'inyectar dos veces no cambia nada');

const yaConTel = '<a href="tel:+34600000000">+34 600 000 000</a>';
ok(injectKelifyPhone(yaConTel, '+34612400795') === yaConTel, 'no pisa un teléfono ya presente');

const sinCuerpo = injectKelifyPhone('<html><body><p>hola</p></body></html>', '+34612400795');
ok(/href="tel:\+34612400795"/.test(sinCuerpo), 'si no hay botón, lo añade antes de </body>');

console.log('== 4. el scraper del captador lo encontraría ==');
const comoLoVeElScraper = (conTel.match(/<a[^>]+href="tel:([^"]+)"/i) || [])[1] || '';
ok(comoLoVeElScraper.replace(/\D/g, '').length >= 9, 'el href tel: tiene dígitos de móvil', comoLoVeElScraper);

console.log(`\n${failures === 0 ? 'OK' : 'FALLO'}: ${checks - failures}/${checks} comprobaciones`);
process.exit(failures === 0 ? 0 : 1);
