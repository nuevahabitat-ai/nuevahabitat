# Prompt VPS — Alfredo automático (alarmas + rebaja WA)

El **panel NH** ya hace la mitad. Falta el **worker Captador** que lea eventos y mande WhatsApp con topes Meta.

## Qué hace el panel ya

1. **Botón «Hoy toca → Alfredo»** (Compradores)  
   - `POST /api/notify?__action=admin-alfredo-alarm-digest`  
   - Telegram ops (`ALFREDO_OPS_CHAT_ID` + `ALFREDO_TELEGRAM_BOT_TOKEN` en Vercel)  
   - Evento VPS: `telegram_comando` / `hoy_toca_compradores`

2. **Rebaja / piso nuevo / alarma comprador** → mismo tipo `panel_dispatch_wa`  
   - Rebaja/nuevo: score ≥ 85, avisos en `comprador_inmueble_wa_avisos`  
   - **Alarma** (botón «Hoy toca» / «Sanear alarmas»): `payload.motivo: seguimiento_comprador`, `wa_kind: buyer`, **prioridad 0**  
   - Un evento por comprador/día: `idempotency_key` `alarma_wa:{comprador_id}:{YYYY-MM-DD}`  
   - `payload.messages[]`: `{ comprador_id, telefono, text, nombre, motivo }` — **sin inmueble_id**  
   - Tras enviar: `admin-comprador-seguimiento-bot` + KPI `wa_comprador` (idempotencia `wa_comprador_seg:…`)  
   - Particulares: `motivo: seguimiento_particular`, `wa_kind: followup`, agent jose/javier

3. **Registrar seguimiento tras WA** (VPS llama al cerrar cada mensaje)  
```http
POST https://www.nuevahabitat.com/api/notify?__action=admin-comprador-seguimiento-bot
Authorization: Bearer $NH_PANEL_API_KEY
Content-Type: application/json

{
  "comprador_id": "uuid",
  "comentario": "WhatsApp rebaja REF-123 · link enviado",
  "agent": "alfredo",
  "channel": "whatsapp",
  "idempotency_key": "wa:rebaja:uuid:inmuebleId"
}
```
   Actualiza `ultimo_contacto_at`, `proxima_alarma_at`, `notas` + evento `contacto_comprador`.

## Cron opcional (mañanas)

```http
POST https://www.nuevahabitat.com/api/cron-alfredo-alarm-digest
Authorization: Bearer $CRON_SECRET
{"limit":5,"dispatchVps":true}
```

## Qué implementar en Captador (tú)

### A) Worker `panel_dispatch_wa`

Cada 1–2 min (o tras poll Supabase `captador_eventos` donde `tipo=panel_dispatch_wa` y no procesado):

1. Leer lote `payload.messages`  
2. Por cada mensaje, respetar **cooldown WA** (5 días / 6 h / 12–15 día — mismos que envío actual)  
3. Enviar WA línea Alfredo (3005) o Javier (3006) según `agent` del evento  
4. Llamar `admin-comprador-seguimiento-bot`  
5. Insertar `comprador_inmueble_wa_avisos` (motivo `rebaja_compatible` o `compatible`)  
6. Evento `wa_comprador` con `entity_id` comprador + inmueble en payload  

**No reenviar** si teléfono ya tiene aviso ese inmueble (doble check).

### B) Alfredo «hoy toca»

Al recibir `hoy_toca_compradores` (payload incluye **`message`** texto completo + `comprador_ids`):

1. **Si `send_telegram`**: enviar `payload.message` al chat ops de Alfredo (el mismo donde ya mandas alarmas vencidas) — **el panel no necesita `ALFREDO_OPS_CHAT_ID` en Vercel** si lo haces aquí.  
2. Comando `/alfredo seguimientos hoy` opcional  
3. Tras cada WA → `admin-comprador-seguimiento-bot`

### C) Nuevo inmueble publicado (futuro cercano)

Panel puede emitir `panel_dispatch_wa` con `motivo: match_nuevo_inmueble` (mismo motor score ≥ 85). Misma cola.

## Tipos evento (añadir en nhLogEvent)

| tipo | Uso |
|------|-----|
| `panel_dispatch_wa` | Lote WA desde panel |
| `contacto_comprador` | Seguimiento registrado (API) |

## Env Vercel (Daniel)

- `ALFREDO_TELEGRAM_BOT_TOKEN`  
- `ALFREDO_OPS_CHAT_ID` (chat ops / Daniel)  

Sin chat ID: el panel igual genera la lista; solo falla el Telegram.

## Prueba

1. Panel: rebaja un inmueble → Encolar WA Alfredo  
2. Supabase: fila `captador_eventos` `panel_dispatch_wa`  
3. VPS: procesar → WA real  
4. Panel: comprador sin alarma, nota nueva, Bots → Actividad `wa_comprador`