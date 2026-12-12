# Migración Vercel → Cloudflare

## Por qué

En plan **Hobby**, Vercel pausa despliegues (p. ej. límite de **Fluid Active CPU**) y limita funciones serverless. Este repo ya lleva **12** handlers en `api/` y un worker pesado (`api/notify.js`), así que encaja mejor en **Cloudflare Workers + Assets**.

## Proyectos en el equipo `nuevahabitat` (Vercel)

| Proyecto | Repo | Dominio producción |
|----------|------|--------------------|
| **nuevahabitat** | `nuevahabitat-ai/nuevahabitat` | `www.nuevahabitat.com` |
| **captador** | `nuevahabitat-ai/captador` | `captador-weld.vercel.app` |
| **gestorhogar** | `nuevahabitat-ai/gestorhogar` | `gestorhogar.com` |

Este documento cubre **nuevahabitat** (implementado en el repo). Los otros dos siguen el mismo patrón: Workers + Assets o Pages, mismos secretos, DNS en Cloudflare.

## Arquitectura (nuevahabitat)

- **`wrangler.toml`**: Workers + Assets, build `node scripts/build-landings.js`.
- **`worker/index.mjs`**: rutas `/api/*`, `cleanUrls` (`.html`), rewrite `/blog/:slug`.
- **`lib/cloudflare/`**: adaptador Vercel `(req,res)` → `Request`/`Response` (no reescribir todas las APIs).
- **`_redirects` / `_headers`**: generados desde `vercel.json` con `node scripts/generate-cloudflare-rules.mjs`.

Los crons que ya llaman la VPS (`scripts/nh-cron-autopilot.sh`, `CRON_SECRET`) **siguen igual**; solo cambia el host. El cron de Vercel `cron-alfredo-alarm-digest` pasa a **Cron Trigger** en `wrangler.toml` (`30 8 * * 1-6` UTC). En plan gratuito el trigger cron puede fallar en deploy (el worker sirve igual); el digest puede seguir por VPS con `CRON_SECRET`.

**Workers runtime:** `api/seo-canonical.js` usa `export default` (sin `createRequire` en el router). `createRequire` rompe en Workers (`import.meta.url` undefined).

## Cutover `www.nuevahabitat.com`

### 1. Cuenta Cloudflare

1. Añadir dominio **nuevahabitat.com** (si no está ya).
2. Workers & Pages → **Create** → conectar GitHub `nuevahabitat-ai/nuevahabitat` **o** deploy manual con Wrangler.

### 2. Secretos / variables

Copiar desde Vercel → **Workers → nuevahabitat → Settings → Variables**:

`NH_PANEL_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `STRIPE_*`, `RESEND_API_KEY`, `CRON_SECRET`, `ALFREDO_TELEGRAM_BOT_TOKEN`, `GROQ_API_KEY`, WhatsApp, Google Calendar, etc.

Usar **Secrets** para valores sensibles (`wrangler secret put NH_PANEL_API_KEY`).

### 3. Primer deploy

```bash
npm install --omit=dev
npx wrangler deploy
```

Comprobar el dominio `*.workers.dev` del worker antes de tocar DNS.

### 4. DNS

En Cloudflare DNS (proxied):

| Tipo | Nombre | Destino |
|------|--------|---------|
| CNAME | `www` | ruta del worker (`nuevahabitat.<account>.workers.dev` o custom domain en Workers) |
| Redirect | apex `nuevahabitat.com` | → `https://www.nuevahabitat.com` |

En **Workers → Triggers → Custom Domains**: `www.nuevahabitat.com`.

### 5. Validación

- `curl -sI https://www.nuevahabitat.com/` → 200
- `curl -sI https://www.nuevahabitat.com/api/compradores` → 401 sin Bearer (esperado)
- `curl -sI https://www.nuevahabitat.com/sitemap.xml` → 200
- Panel admin login, Stripe webhook (dashboard Stripe apunta al mismo path `/api/stripe-webhook`)

### 6. Apagar Vercel

Cuando DNS propague y todo esté verde: desconectar Git en el proyecto Vercel `nuevahabitat` o borrar el proyecto para no confundir despliegues.

## CI (opcional)

Workflow `.github/workflows/cloudflare-deploy.yml` con secretos de repo:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

## Mantenimiento

- Tras cambiar `vercel.json` redirects/headers: `node scripts/generate-cloudflare-rules.mjs` y commit `_redirects` / `_headers`.
- Nuevas rutas API: tabla `EXACT` en `lib/cloudflare/api-router.mjs` (misma lógica que rewrites en `vercel.json`).
- Comprobar bundle: `npx wrangler deploy --dry-run`.

## captador y gestorhogar

1. Clonar patrón `wrangler.toml` + worker adaptador.
2. Si es Next.js (`captador`), valorar **OpenNext** o Workers con build del framework.
3. `gestorhogar.com`: igual que NH — custom domain en Workers + variables en dashboard.