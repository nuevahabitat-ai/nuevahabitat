# Indexación Google Search Console — NuevaHabitat

Resumen de los **motivos habituales** en GSC y qué hace el sitio.

## Motivos esperados (no son fallos)

| Motivo GSC | Qué es | Acción |
|------------|--------|--------|
| **Página con redirección** (~65) | `.html` → URL limpia, `/blog-articulo?slug=` → `/blog/slug`, `/inmuebles?q=` → hash | Normal. Validar en GSC y dejar. |
| **Bloqueada por robots.txt** (~15) | `/panel`, `/login`, `/registro`, `/api/` | Correcto: no deben indexarse. |
| **Excluida por noindex** (~32) | Gracias, confirmar cuenta, captar comprador, búsquedas `?q=`, demos | Correcto si son utilidad o duplicados. |
| **Página alternativa con canónica** (~17) | Google rastrea URL secundaria y respeta la canónica | Normal si la canónica es la URL limpia. |

## Motivos a mejorar en sitio

| Motivo | Causa típica | Cambios en repo |
|--------|--------------|-----------------|
| **Rastreada: sin indexar** | Fichas muy “vacías” en HTML inicial (JS tardío), landings parecidas | Canónica + `robots` en `inmueble-detalle`; canónica temprana en blog; contenido único. |
| **Descubierta: sin indexar** | Cola de rastreo, sitemap nuevo | Sitemap ampliado (planes venta); enlaces internos desde hub `/vender`, `/mapa-del-sitio`. |
| **Duplicada: canónica distinta** | `blog-articulo` vs `/blog/slug`, `www` vs sin `www` | 301 blog + canónica en `<head>` desde path. |
| **Error redirección / 404** | URL antigua o enlace roto | Revisar fila concreta en GSC → añadir 301 en `vercel.json` o corregir enlace. |

### Ejemplos concretos (GSC, dic 2026)

| Motivo | URL | Fix |
|--------|-----|-----|
| 404 | `/inmobiliaria-precio-fijo-cornella-de-llobregat-barcelona` | 301 → `/inmobiliaria-precio-fijo-cornella-barcelona` (slug renombrado) |
| Error redirección | `/blog-articulo?slug=valoracion-gratis-barcelona` | Hoy: 301 → `/blog/valoracion-gratis-barcelona` (200). Validar corrección en GSC si el último rastreo es anterior al fix. |

## Comprobaciones tras deploy

1. `https://www.nuevahabitat.com/sitemap.xml` incluye hubs de venta y landings `indexable: true`.
2. Inspección de URL en GSC: `/blog/{slug}`, `/venta-clasica-barcelona`, ficha `inmueble-detalle?id=`.
3. **Solicitar indexación** solo para URLs clave (home, planes, 5–10 landings prioritarias), no para miles a la vez.

## Scripts

- `node scripts/audit-seo-indexacion.mjs` — muestra URLs del sitemap y cabeceras HTTP.
- Revalidar en GSC → Indexación → cada motivo → **Validar corrección** tras deploy.
- Listado y prioridades **Rastreada: sin indexar** (38 URLs): [GSC-RASTREADA-SIN-INDEXAR.md](GSC-RASTREADA-SIN-INDEXAR.md). Hubs `/vender`, `/comprar` y `/mapa-del-sitio` enlazan primero esas URLs.