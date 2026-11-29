# M3 — Bots sanean alarmas (prompt completo)

## Objetivo

El **panel** marca alarmas (compradores + particulares). Los **bots** las ejecutan sin que Daniel pulse cada ficha:

- WA / Telegram seguimiento  
- Actualizar `ultimo_contacto_at`, `proxima_alarma_at`, notas/seguimientos  
- Panel “en verde”: contador de alarmas baja

## Órdenes desde el panel (ya implementado)

| Botón panel | Evento `captador_eventos.tipo` | Agente |
|-------------|--------------------------------|--------|
| Alfredo · alarmas compradores | `panel_order_sanear_compradores` | alfredo |
| José/Javier · particulares | `panel_order_sanear_particulares` | jose / javier |
| Sanear todo | `panel_order_sanear_todo` | mixto |
| Hoy toca | `telegram_comando` / `hoy_toca_compradores` | alfredo |
| Encolar pisos | `panel_dispatch_wa` | alfredo |

**Poll** cada 60–120s (o integrar en worker `workers/nh-panel-dispatch.mjs`).

## Payload típico `panel_order_sanear_compradores`

```json
{
  "intent": "sanear_compradores",
  "auto_execute": true,
  "count": 10,
  "comprador_ids": ["uuid", "..."],
  "items": [{ "entity_id", "telefono", "nombre", "zona" }],
  "message": "texto para Telegram",
  "acciones": ["wa_seguimiento", "registrar_seguimiento_api", "actualizar_proxima_alarma"]
}
```

## Qué debe hacer M3 por cada ítem

### Comprador (Alfredo)

1. Si hay `telefono` y tope WA OK → plantilla seguimiento (línea 3005).
2. `POST /api/notify?__action=admin-comprador-seguimiento-bot` con `NH_PANEL_API_KEY`.
3. Evento `contacto_comprador` + `wa_comprador` si aplica.

### Particular (José / Javier)

1. WA plantilla seguimiento captación (línea José/Javier).
2. Insert `particulares_seguimientos` vía Supabase o API NH si existe.
3. `PATCH` `ultimo_contacto_at` + `proxima_alarma_at` (+14d configurable).
4. Evento `seguimiento_particular`.

## Automático (cron VPS — recomendado)

| Hora | Acción |
|------|--------|
| 09:30 L–S | Poll alarmas → si `count>0` y horario WA, ejecutar top 5 compradores |
| 10:00 L–S | Top 5 particulares en alarma (José slot :00, Javier :15) |
| 18:00 | Resumen Telegram: alarmas pendientes vs saneadas |

**No chocar** con cuestionario compradores ya existente: misma cola, prioridad alarmas.

## Reglas

- Máx **5–10** por tick (topes Meta).
- No tocar `descartado` / `captado`.
- Idempotencia: `idempotency_key` por comprador+ día.

## APIs NH

```
POST .../api/notify?__action=admin-comprador-seguimiento-bot
POST .../api/captador-events  (log inverso)
```

## Prueba

1. Panel → Bots → **Alfredo · alarmas compradores**
2. Supabase: fila `panel_order_sanear_compradores`
3. VPS: procesa → WA + ficha sin alarma
4. Panel: badge alarmas baja

## Repo

- `workers/nh-panel-dispatch.mjs`
- `docs/CONTABO-DAVO-WORKER.md` (mismo servidor)
- `docs/PROMPT-ALFREDO-AUTOMATIZACION-VPS.md` (WA pisos)