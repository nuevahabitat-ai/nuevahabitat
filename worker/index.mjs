import { handleApiRequest, resolveApiRoute } from '../lib/cloudflare/api-router.mjs';

function normalizePath(pathname) {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
  return pathname;
}

/** Rewrites estáticos (sin API). */
function rewriteStaticUrl(url) {
  const path = normalizePath(url.pathname);
  const blogMatch = path.match(/^\/blog\/([^/]+)$/);
  if (blogMatch) {
    const next = new URL(url);
    next.pathname = '/blog-articulo';
    next.searchParams.set('slug', decodeURIComponent(blogMatch[1]));
    return next;
  }
  if ((path === '/blog-articulo' || path === '/blog-articulo.html') && url.searchParams.get('slug')) {
    return null;
  }
  return null;
}

function shouldTryHtml(url) {
  const path = normalizePath(url.pathname);
  if (path.startsWith('/api/')) return false;
  if (path === '/sitemap.xml') return false;
  if (path.includes('.')) return false;
  return true;
}

async function fetchAsset(env, request, url) {
  return env.ASSETS.fetch(new Request(url.toString(), request));
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (resolveApiRoute(url)) {
      return handleApiRequest(request);
    }

    let assetUrl = rewriteStaticUrl(url) || url;

    if (shouldTryHtml(assetUrl)) {
      const htmlUrl = new URL(assetUrl);
      htmlUrl.pathname = `${assetUrl.pathname}.html`;
      const htmlRes = await fetchAsset(env, request, htmlUrl);
      if (htmlRes.status !== 404) return htmlRes;
    }

    return fetchAsset(env, request, assetUrl);
  },

  async scheduled(event, env, ctx) {
    const url = 'https://www.nuevahabitat.com/api/cron-alfredo-alarm-digest';
    const headers = {};
    if (env.CRON_SECRET) headers.Authorization = `Bearer ${env.CRON_SECRET}`;
    const req = new Request(url, { method: 'POST', headers });
    ctx.waitUntil(handleApiRequest(req));
  },
};