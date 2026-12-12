# M3 — Fase 2: rebajas con link WA, órdenes panel, matching comprador

**Objetivo:** Al bajar precio (≥500 €) o publicar piso, **Alfredo** manda WhatsApp con **enlace** solo a compradores que **buscan algo compatible** (zona, precio, habitaciones, criterios). Las **órdenes** del panel (Alfredo / José / Javier) las ejecuta el VPS sin pasos manuales.

**Ya existe en panel (no reimplementar matching en Captador):**

| Pieza | Dónde |
|-------|--------|
| Cruce comprador ↔ inmueble | `lib/comprador-matching-core.js` + `inmueble-compatibles-wa-auto.js` |
| Regla comercial | Score **≥ 85**, etiqueta **Excelente**, máx 25 por lote |
| Texto rebaja + URL | `buildRebajaWaText` → `https://www.nuevahabitat.com/inmueble-detalle?id=…` |
| Encolar evento | `dispatchWaPlanToVps` → `captador_eventos.tipo = panel_dispatch_wa`, `motivo: rebaja_compatible` |
| Órdenes sanear | `panel_order_sanear_*` vía Bots / `admin-bot-panel-order` |
| Worker NH | `workers/nh-panel-dispatch.mjs` → `POST /nh/dispatch` en Captador |

---

## A) Rebaja de precio → WA Alfredo con link

### Flujo operativo (Daniel)

1. Panel → Inmuebles → bajar precio **≥ 500 €**.
2. Modal **Avisar visitantes** → **«Encolar WA Alfredo (lista seleccionada)»** (audiencia del modal) o **Solo Excelente**.
3. API audiencia: `admin-rebaja-wa-audiencia`. API Excelente: `admin-rebaja-wa-auto` con `dispatch: true`.
4. Prompt VPS DeepSeek: `docs/PROMPT-DEEPSEEK-REBAJA-AUDIENCIA-ALFREDO.md`.
4. VPS: procesa `panel_dispatch_wa` en el siguiente tick (cron 1 min).

### Qué debe hacer Captador (`POST /nh/dispatch`)

Por cada `payload.messages[]`:

- `telefono`, `text` (ya incluye link), `comprador_id`, `score`
- Respetar topes + **guard** (teléfono = comprador activo exacto, no líneas internas).
- **Dedupe:** `comprador_inmueble_wa_avisos`; **excepción:** rebaja más barata → sí reenviar (ya en motor NH).
- Tras envío OK:
  - `POST /api/notify?__action=admin-comprador-seguimiento-bot`
  - insert aviso WA + KPI `wa_comprador`

### Prueba

1. Rebaja de prueba en inmueble con ≥1 compatible Excelente.
2. Supabase: evento `panel_dispatch_wa`, `motivo: rebaja_compatible`.
3. Log: `Panel NH dispatch: N enviado(s)`.
4. Panel: Bots → Actividad `wa_comprador`, ficha sin alarma nueva.

---

## B) Piso nuevo / compatible (mismo motor)

- API: `admin-nuevo-inmueble-wa-auto` + `dispatch: true`
- Modal: **Encolar Alfredo** tras publicar (`nhEncolarWaNuevoInmueble`).
- Mismo pipeline `panel_dispatch_wa`, `motivo: nuevo_inmueble`.

---

## C) Órdenes desde panel → Alfredo / José / Javier

| Botón panel | Evento |
|-------------|--------|
| Alfredo · alarmas compradores | `panel_order_sanear_compradores` |
| José / Javier · particulares | `panel_order_sanear_particulares` |
| Sanear todo | `panel_order_sanear_todo` |
| Hoy toca | `telegram_comando` / `hoy_toca_compradores` |

**Worker NH** (por comprador en alarma): WA seguimiento plantilla 3005 + `admin-comprador-seguimiento-bot` (sin link de piso salvo que el panel enriquezca `items[]` en el futuro).

**Particulares:** `POST /nh/particular/seguimiento` (José/Javier, slot :30).

---

## D) Criterios de “mismo perfil de búsqueda” (panel)

El panel **ya filtra** antes de encolar. M3 solo consume el lote; no recalcular scores en VPS salvo doble check de duplicados.

- **Zona:** `zona_buscada` vs barrio/municipio del inmueble (grupos zona en matching).
- **Precio:** dentro de `presupuesto_min` / `presupuesto_max` del comprador.
- **Tipo / hab / m² / ascensor / terraza / exterior:** criterios duros en `scoreCompradorInmueble`.
- Solo **Excelente (≥85)** entra en WA automático comercial.

---

## E) Panel (implementado)

- Config → **Tras rebaja, encolar Alfredo** (default on): al abrir modal de rebaja se llama `admin-rebaja-wa-auto` con `dispatch: true`.
- Cron Vercel **08:30 UTC lun–sáb** → `/api/cron-alfredo-alarm-digest`: digest Telegram + `panel_order_sanear_compradores` (top 5). Requiere `CRON_SECRET` en Vercel.

---

## F) Guardas que explican “no sale nada”

| Síntoma | Motivo |
|---------|--------|
| Sin `wa_comprador` | Guard, cooldown 5d, franja 09–20, teléfono no coincide literal, comprador también en `particulares`, líneas internas bloqueadas |
| 0 mensajes en plan | Ningún Excelente sin aviso previo |
| pending en motor | Reintenta siguiente tick |
| «Encolado» otra vez y no pasa nada | El panel reactiva el lote (`status=pending`) al repetir **Encolar Alfredo** con la misma rebaja |

Log: `/var/log/nh-panel-dispatch.log` + contenedor worker.

---

## G) Env / checklist VPS (M3)

- `NH_PANEL_DISPATCH_ENABLED=0` en Captador poller (único consumidor = worker NH).
- Cron `* * * * *` → `nh-panel-dispatch.sh`.
- `NH_PANEL_API_KEY`, Supabase service role, `NH_WORKER_INTERNAL_TOKEN`, Captador en `:3003`.
- Modo real (sin `NH_PANEL_DISPATCH_DRY_RUN=1` en pruebas).

---

## Doc relacionada

- `docs/PROMPT-M3-SANEAMIENTO-ALARMAS.md`
- `docs/PROMPT-ALFREDO-AUTOMATIZACION-VPS.md`
- `docs/CONTABO-DAVO-WORKER.md`