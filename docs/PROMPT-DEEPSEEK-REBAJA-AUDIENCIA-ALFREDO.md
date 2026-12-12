# Prompt DeepSeek (VPS Captador) — Rebaja → Alfredo WA con link

Copiar y pegar en Harness **Captador** cuando el panel encola rebajas y hace falta que el motor **vacíe el lote completo**.

---

## Contexto panel NH (dic 2025)

- Tras bajar precio, el operador abre **Avisar rebaja** y pulsa **«Encolar WA Alfredo (lista seleccionada)»** (o auto si Config → rebaja Alfredo).
- API: `POST https://www.nuevahabitat.com/api/notify?__action=admin-rebaja-wa-audiencia`
- Crea o **reactiva** un `captador_eventos` con:
  - `tipo`: `panel_dispatch_wa`
  - `agent`: `alfredo`
  - `motivo` en payload: `rebaja_compatible`
  - `idempotency_key`: `rebaja_dispatch:{inmueble_id}:{precio_nuevo_entero}`
  - `payload.messages[]`: `{ comprador_id, telefono, text, inmueble_id, precio_notificado, … }`
  - **`text` ya incluye** el enlace: `https://www.nuevahabitat.com/inmueble-detalle?id=…`
  - `payload.send_policy`: `{ min_gap_minutes: 5, complete_batch: true, source: 'rebaja_modal_audiencia' }`

Audiencia = visitas NH + Idealista + compatibles con **teléfono + comprador** en BD (no solo Excelente ≥85).

Worker NH: `workers/nh-panel-dispatch.mjs` (cron ~1 min) → `POST http://127.0.0.1:3003/nh/dispatch`.

---

## Orden para DeepSeek (implementar / verificar en Captador)

```
Objetivo: En cada rebaja encolada desde el panel NH, Alfredo (línea 3005) debe 
ENVIAR por API todos los mensajes del lote panel_dispatch_wa con motivo rebaja_compatible,
con el texto que trae el panel (incluye link al piso). No dejar el batch a medias.

Tareas:

1) POST /nh/dispatch
   - Leer captador_eventos pending: tipo panel_dispatch_wa, agent alfredo.
   - Por cada message en payload.messages[]:
     · kind buyer / rebaja (no followup propietario).
     · Enviar payload.text tal cual (no recortar el URL).
     · Respetar topes Meta PERO reintentar en ticks siguientes hasta vaciar el lote
       (complete_batch: true en send_policy cuando exista).
     · Intervalo objetivo ~5 min entre envíos en la misma línea si send_policy.min_gap_minutes=5
       (no abandonar a los 5 del tick si quedan pending en el mismo evento).

2) Tras cada WA OK:
   - POST https://www.nuevahabitat.com/api/notify?__action=admin-comprador-seguimiento-bot
     Bearer NH_PANEL_API_KEY
     { comprador_id, comentario: "WhatsApp rebaja {ref} · link enviado", agent: "alfredo", channel: "whatsapp" }
   - Insert comprador_inmueble_wa_avisos (motivo rebaja, precio_notificado del payload).
   - KPI captador_eventos wa_comprador (entity comprador + inmueble en payload).
   - Registrar en outbound-log (tabla única fuente de verdad) línea 647 Alfredo.

3) Dedupe rebaja:
   - NO reenviar si ya hay aviso mismo inmueble + precio_notificado >= precio nuevo.
   - SÍ reenviar si la rebaja es MÁS BARATA que el último precio notificado (regla panel).

4) Diagnóstico:
   - Si messages.length > 0 y enviados=0 en franja 09-20 → log motivo por mensaje (guard, cooldown, tel).
   - Al cerrar batch: marcar payload.vps_dispatch_summary { enviados, saltados, errores }.

5) No tocar el matching en VPS: el panel ya filtró la audiencia.

Prueba: rebaja inmueble NH-2026-4214 385000→379000, batch rebaja_dispatch:*:379000,
esperar N wa_comprador en Supabase y mismos N en outbound-log el mismo día.
```

---

## Panel (Daniel)

- Si falla encolar con error JS → actualizar panel (export `loadWaAvisosPorComprador`).
- Reencolar: mismo botón verde **reactiva** pending (misma idempotency_key).
- Manual: «Enviar avisos» abre wa.me; **no sustituye** a Alfredo.

Ver también: `docs/PROMPT-M3-FASE2-REBAJA-Y-ORDENES.md`, `docs/CONTABO-DAVO-WORKER.md`.