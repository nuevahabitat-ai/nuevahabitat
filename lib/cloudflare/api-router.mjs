/**
 * Resuelve rutas /api/* y rewrites de vercel.json a handlers Vercel.
 * Imports estáticos (requerido para que Wrangler empaquete lib/server).
 */
import { runVercelHandler } from './vercel-adapter.mjs';

import notifyHandler from '../../api/notify.js';
import compradoresHandler from '../../api/compradores.js';
import particularesHandler from '../../api/particulares.js';
import importParticularHandler from '../../api/import-particular.js';
import disponibilidadHandler from '../../api/disponibilidad.js';
import onboardingVendedorHandler from '../../api/onboarding-vendedor.js';
import alfredoTelegramHandler from '../../api/alfredo-telegram.js';
import stripeCheckoutHandler from '../../api/stripe-checkout.js';
import stripeWebhookHandler from '../../api/stripe-webhook.js';
import sitemapHandler from '../../api/sitemap.js';
import whatsappWebhookHandler from '../../api/whatsapp/webhook.js';
/** @typedef {{ handler: Function, query?: Record<string,string>, rawBody?: boolean }} RouteTarget */

/** @type {Record<string, RouteTarget>} */
const EXACT = {
  '/api/notify': { handler: notifyHandler },
  '/api/compradores': { handler: compradoresHandler },
  '/api/particulares': { handler: particularesHandler },
  '/api/import-particular': { handler: importParticularHandler },
  '/api/disponibilidad': { handler: disponibilidadHandler },
  '/api/onboarding-vendedor': { handler: onboardingVendedorHandler },
  '/api/alfredo-telegram': { handler: alfredoTelegramHandler },
  '/api/stripe-checkout': { handler: stripeCheckoutHandler },
  '/api/stripe-webhook': { handler: stripeWebhookHandler, rawBody: true },
  '/api/seo-canonical': { handler: notifyHandler, query: { __action: 'seo-canonical' } },
  '/api/sitemap': { handler: sitemapHandler },
  '/api/whatsapp/webhook': { handler: whatsappWebhookHandler },
  '/api/kelify-relay': { handler: notifyHandler, query: { __action: 'kelify-relay' } },
  '/api/fotocasa-relay': { handler: notifyHandler, query: { __action: 'fotocasa-relay' } },
  '/api/yaencontre-relay': { handler: notifyHandler, query: { __action: 'yaencontre-relay' } },
  '/api/leads': { handler: notifyHandler, query: { __action: 'insert-lead' } },
  '/api/account': { handler: notifyHandler, query: { __action: 'account' } },
  '/api/google-calendar-oauth': { handler: notifyHandler, query: { __action: 'google-calendar-oauth' } },
  '/api/stripe-verify-session': { handler: stripeCheckoutHandler, query: { __action: 'verify-session' } },
  '/api/panel-propietario': { handler: stripeCheckoutHandler, query: { __action: 'panel-propietario' } },
  '/api/inmuebles-canonical': { handler: notifyHandler, query: { __action: 'seo-canonical', role: 'inmuebles' } },
  '/api/seo-blog-canonical': { handler: notifyHandler, query: { __action: 'seo-canonical', role: 'blog' } },
  '/api/cron-presupuesto-compradores': {
    handler: notifyHandler,
    query: { __action: 'cron-presupuesto-compradores' },
  },
  '/api/cron-captador-pipeline': { handler: notifyHandler, query: { __action: 'cron-captador-pipeline' } },
  '/api/captador-events': { handler: notifyHandler, query: { __action: 'captador-events-ingest' } },
  '/api/captador-events/pending': { handler: notifyHandler, query: { __action: 'captador-events-pending' } },
  '/api/captador-events/status': { handler: notifyHandler, query: { __action: 'captador-events-status' } },
  '/api/cron-alfredo-alarm-digest': { handler: notifyHandler, query: { __action: 'cron-alfredo-alarm-digest' } },
  '/api/cron-nh-autopilot': { handler: notifyHandler, query: { __action: 'cron-nh-autopilot' } },
  '/api/cron-rebaja-wa-auto': { handler: notifyHandler, query: { __action: 'cron-rebaja-wa-auto' } },
  '/api/cron-panel-telegram-relay': {
    handler: notifyHandler,
    query: { __action: 'cron-panel-telegram-relay' },
  },
};

function normalizePath(pathname) {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
  return pathname;
}

function matchSeoRewrite(url) {
  const path = normalizePath(url.pathname);
  const slug = url.searchParams.get('slug');
  const q = url.searchParams.get('q');

  if ((path === '/blog-articulo' || path === '/blog-articulo.html') && slug) {
    return { handler: seoCanonicalHandler, query: { role: 'blog', target: slug } };
  }
  if ((path === '/inmuebles' || path === '/inmuebles.html') && q) {
    return { handler: seoCanonicalHandler, query: { role: 'inmuebles', target: q } };
  }
  return null;
}

export function resolveApiRoute(url) {
  const path = normalizePath(url.pathname);
  if (path === '/sitemap.xml') {
    return EXACT['/api/sitemap'];
  }
  const seo = matchSeoRewrite(url);
  if (seo) return seo;
  return EXACT[path] || null;
}

export async function handleApiRequest(request) {
  const url = new URL(request.url);
  const target = resolveApiRoute(url);
  if (!target) {
    return new Response(JSON.stringify({ ok: false, error: 'Not found' }), {
      status: 404,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
  return runVercelHandler(target.handler, request, {
    query: target.query,
    rawBody: target.rawBody,
  });
}