# Acciones VPS (M3) — tras deploy NH

**Objetivo:** panel auto-ordenado + cola con prioridad + matching sin pulsaciones.

## 1. Supabase (Daniel o M3 con acceso SQL)

Ejecutar en SQL Editor:

- `076_captador_eventos.sql` (si falta)
- **`077_captador_eventos_prioridad.sql`** (nuevo — obligatorio para cola)

## 2. Cron VPS (Contabo) — `CRON_SECRET` **o** `NH_PANEL_API_KEY`

Ambas valen para `POST /api/cron-nh-autopilot` (desde deploy post-fallback). Ideal: misma `CRON_SECRET` en Vercel y `/opt/captador/.env`.

```bash
# Cada 30 min laboral (además del worker NH cada 1 min)
*/30 8-19 * * 1-6 root CRON_SECRET='…' NH_PUBLIC_URL='https://www.nuevahabitat.com' /ruta/repo/scripts/nh-cron-autopilot.sh >> /var/log/nh-autopilot.log 2>&1
```

Prueba:

```bash
curl -sS -X POST "$NH_PUBLIC_URL/api/cron-nh-autopilot" \
  -H "Authorization: Bearer $CRON_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"forceSanear":true,"dryRun":true}'
```

## 3. Cola con prioridad (sustituir FIFO puro)

**Poll pendientes:**

```http
POST /api/captador-events/pending
Authorization: Bearer $CRON_SECRET   # o NH_PANEL_API_KEY

{ "limit": 30 }
```

Respuesta: `prioridad` 0→3, `status` pending|processing, orden **prioridad ASC, created_at ASC**.

**Marcar procesado:**

```http
POST /api/captador-events/status
Authorization: Bearer $CRON_SECRET

{ "event_id": "uuid", "status": "processing", "attempts": 1 }
{ "event_id": "uuid", "status": "done" }
```

En `listNhPanelDispatches` / worker NH: usar este endpoint o la misma query PostgREST.

## 4. Git Captador (bloqueante)

Primer commit con worker + `packages/shared` (fases 1–2). Enviar SHA.

## 5. Seguís en Captador (no NH)

| Tema | Acción |
|------|--------|
| Kelify entrada | páginas/ventanas, phone-dup reintent, bajar `CAPTADOR_RECIENTE_ESPERA_SCRAPER_MS` |
| Intención particular | en respuesta WA: visita/colaboro → `visita`, vendido → `descartado` + `particular_estado` |
| Javier | `JAVIER_QUEUE_WA_DRAIN_ACTIVE=1` |
| Zona comprador | no pisar `zona_buscada` con dirección anuncio en `alfredo-wa-outreach` |
| Worker | procesar `panel_dispatch_wa` motivo `nuevo_inmueble` y `rebaja_compatible` igual (payload ya trae `precio`, `messages[]`) |

## 6. Qué hace NH sin tocar VPS

- Autopilot encola rebajas + pisos nuevos + saneos + captado por teléfono.
- Idempotencia: `rebaja_dispatch:{inmueble}:{precio}`, `nuevo_dispatch:{inmueble}`.

Confirmad por Telegram cuando el cron responda `200` con `steps.rebaja_wa` / `steps.nuevo_inmueble_wa`.