# Worker del panel NH — VPS Contabo / Davo

**Worker:** `workers/nh-panel-dispatch.mjs` (repo `nuevahabitat`)
**Dónde se ejecuta:** en el VPS del Captador (`/opt/captador/workers/`), con cron.
**Fuente de verdad del código:** este repo. La copia del VPS se actualiza al desplegar.

> El panel de Nueva Hábitat **no envía WhatsApp**: encola órdenes en
> `captador_eventos`. Este worker las ejecuta en el VPS, que es donde están
> las credenciales de Meta y los topes anti-spam.

---

## 1. Arquitectura

```
 Panel NH (Vercel)                VPS Contabo/Davo
┌────────────────────┐           ┌──────────────────────────────────────────┐
│ Compradores →      │  insert   │ worker NH (cron 1 min)                   │
│ «Encolar Alfredo»  │──────────▶│  workers/nh-panel-dispatch.mjs           │
│                    │ captador_ │        │                                 │
│ «Hoy toca»         │  eventos  │        ├─ /nh/dispatch  ─────┐            │
└────────────────────┘           │        ├─ /nh/wa/send   ─────┤            │
                                 │        └─ /nh/particular ───┤            │
                                 │                            ▼            │
                                 │   ┌──────────────────────────────────┐    │
                                 │   │ worker Captador (contenedor)     │    │
                                 │   │  · topes Meta (ventana, gap,     │    │
                                 │   │    cupos, cooldown 5d)           │    │
                                 │   │  · guard de audiencia             │    │
                                 │   │  · doble check (avisos NH)       │    │
                                 │   │  · evento KPI wa_comprador       │    │
                                 │   │  → línea 3005 (Alfredo)          │    │
                                 │   └──────────────────────────────────┘    │
                                 └──────────────────────────────────────────┘
```

**El worker NH orquesta; el worker del Captador es el único que envía.** No se
reimplementan los topes en este repo: se delegan por HTTP interno
(`127.0.0.1:3003`), así que no hay dos copias de la lógica anti-spam que
puedan divergir.

### Endpoints internos del worker del Captador

Se habilitan definiendo `NH_WORKER_INTERNAL_TOKEN` (si no, quedan abiertos a
`127.0.0.1`):

| Endpoint | Qué hace |
|----------|----------|
| `POST /nh/dispatch` | Procesa los `panel_dispatch_wa` pendientes (doble check, cooldown, envío, aviso en NH, `admin-comprador-seguimiento-bot`, KPI). |
| `POST /nh/wa/send` | Envía **un** WhatsApp con los topes del Captador (`kind`: `buyer` / `followup` / `first_contact`…). |
| `POST /nh/particular/seguimiento` | Cierra el seguimiento de un propietario: `particulares_seguimientos`, `ultimo_contacto_at`, `proxima_alarma_at` y evento KPI. |

---

## 2. Qué procesa en cada tick

| Evento (`captador_eventos.tipo`) | Acción |
|----------------------------------|--------|
| `panel_dispatch_wa` | WhatsApp con el enlace del piso (Alfredo/Javier). Doble check con `comprador_inmueble_wa_avisos`; una **rebaja más barata sí se envía**. Cierra con `admin-comprador-seguimiento-bot` y evento KPI `wa_comprador`. |
| `telegram_comando` (`intent: hoy_toca_compradores`) | Reenvía `payload.message` al chat de operaciones de Telegram. |
| `hoy_toca_compradores` | Igual que el anterior. |
| `panel_order_sanear_compradores` | Digest a Telegram + seguimiento WhatsApp a los compradores en alarma (Alfredo) + cierre en el panel. |
| `panel_order_sanear_particulares` | Digest a Telegram + seguimiento WhatsApp a los propietarios (José/Javier) + `particulares_seguimientos` y próxima alarma (+14 días). |
| `panel_order_sanear_todo` | Compradores + particulares. |

### Reglas (heredadas del Captador, no se duplican aquí)

- Máximo **5–10 mensajes por tick** (`NH_PANEL_MAX_PER_TICK`, por defecto 5).
- Fuera de horario, hueco de línea o cupo → **se reintenta** en el siguiente tick.
- Compradores **descartados / pausados / no compradores en el panel** → descartado
  (no se reintenta).
- Sin doble check: si ya hay aviso para ese piso no se repite (salvo rebaja más barata).
- Idempotencia por **comprador/propietario y día** (estado propio del worker).
- Seguimientos de propietarios: el tipo `followup` solo sale **en :30** y dentro de
  la franja de su línea (José 12:00–16:00 y 19:00–20:00; Javier 3006).

---

## 3. Variables de entorno

| Variable | Para qué | Ejemplo |
|----------|----------|---------|
| `NH_SUPABASE_URL` | REST de Supabase (misma que Vercel). | `https://xxxx.supabase.co` |
| `NH_SUPABASE_SERVICE_KEY` | Service role para leer `captador_eventos`. | `sb_secret_…` |
| `NH_PANEL_API_KEY` | **La misma clave que Vercel.** Bearer para `api/notify` y `api/captador-events`. | `nh_…` |
| `NH_BASE_URL` | Base del panel. Por defecto `https://www.nuevahabitat.com`. | — |
| `CAPTADOR_WORKER_URL` | Worker del Captador. Por defecto `http://127.0.0.1:3003`. | — |
| `NH_WORKER_INTERNAL_TOKEN` | Token Bearer para las rutas `/nh/*` (opcional pero recomendado). | aleatorio |
| `ALFREDO_TELEGRAM_BOT_TOKEN` / `TELEGRAM_BOT_TOKEN` | Token del bot de Telegram. | `123:ABC…` |
| `TELEGRAM_OPS_CHAT_ID` | Chat de ops. Si falta, se busca en `private_integrations` (`telegram_ops_chat_id`), que es lo que guarda el panel. | `-100…` |
| `NH_DISPATCH_DIR` | Dónde se guarda el estado. Por defecto `/opt/captador/data`. | — |
| `NH_PANEL_MAX_PER_TICK` | Máximo de WA por tick. | `5` |
| `NH_PANEL_DISPATCH_DRY_RUN` | `1` = no sale ningún WhatsApp ni se toca ninguna ficha. | `0` |
| `NH_PANEL_ALARM_DAYS` | Días hasta la próxima alarma tras un seguimiento. | `14` |
| `NH_PANEL_LOOKBACK_HOURS` | Ventana de lectura de eventos. | `72` |

> El token de Telegram y el chat de ops **no hace falta que estén en Vercel**:
> el worker corre en el VPS y los resuelve allí. Si el chat no aparece, escribe
> cualquier mensaje al bot `@Alfredo_nuevahabitat_bot` una vez: el panel guarda
> el chat en `private_integrations` y el worker lo encuentra solo.

---

## 4. Instalación en el VPS

### 4.1 Copiar el worker

```bash
mkdir -p /opt/captador/workers
# (el fichero se despliega desde el repo: workers/nh-panel-dispatch.mjs)
node --check /opt/captador/workers/nh-panel-dispatch.mjs
```

### 4.2 Wrapper (carga el .env del Captador)

`/opt/captador/scripts/nh-panel-dispatch.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
set -a
. /opt/captador/.env
set +a
exec /usr/bin/node /opt/captador/workers/nh-panel-dispatch.mjs
```

```bash
chmod +x /opt/captador/scripts/nh-panel-dispatch.sh
```

### 4.3 Cron (cada minuto)

`/etc/cron.d/nh-panel-dispatch`:

```
* * * * * root /opt/captador/scripts/nh-panel-dispatch.sh >> /var/log/nh-panel-dispatch.log 2>&1
```

### 4.4 Evitar doble procesamiento

El worker del Captador tiene un poller propio (`NH_PANEL_DISPATCH_ENABLED`,
cada 120 s). Con el worker NH desplegado, **solo uno debe consumir los
eventos**: pon en `/opt/captador/.env`:

```bash
NH_PANEL_DISPATCH_ENABLED=0
NH_WORKER_INTERNAL_TOKEN=<token aleatorio>
```

y recrea el contenedor (`docker compose -p alfredo -f docker-compose.alfredo.yml up -d --no-deps worker`)
para que recoja el `.env`.

> Con los dos activos a la vez, la_state del motor (cursor + `done`) es
> compartida, pero dos llamadas simultáneas podrían llegar a enviar el mismo
> WhatsApp. Mejor un solo consumidor.

---

## 5. Pruebas

### Modo seguro (sin WhatsApp)

```bash
NH_PANEL_DISPATCH_DRY_RUN=1 /opt/captador/scripts/nh-panel-dispatch.sh
```

Sale por log lo que **habría** enviado (`[dry-run]`) y no se escribe nada en las
fichas de compradores ni en `particulares_seguimientos`.

### Prueba real del enlace (con teléfono de control)

1. Panel → Compradores → ficha de prueba → *Encolar Alfredo*.
2. `tail -f /var/log/nh-panel-dispatch.log`.
3. Comprobar en `comprador_inmueble_wa_avisos` que hay una fila y que en
   `captador_eventos` aparece el KPI `wa_comprador`.

### Prueba del digest de Telegram

Panel → Compradores → **Hoy toca → Alfredo**: debe llegar al chat de ops y el
evento queda con `payload.vps_processed_at`.

---

## 6. Estado y diagnóstico

- Estado del worker: `NH_DISPATCH_DIR/nh-panel-worker.json`
  (`events` con lo ya atendido, `daily` con la idempotencia por día).
- Estado del motor de WhatsApp (dentro del contenedor):
  `/data/nh-panel-dispatch.json` (`cursor`, `events.done`, `pending`).
- Log: `/var/log/nh-panel-dispatch.log`.
- Estado del panel: `captador_eventos.payload.vps_processed_at` /
  `panel_telegram_sent` / `vps_telegram`.

### Problemas frecuentes

| Síntoma | Causa habitual |
|---------|----------------|
| «no se pudo delegar el despacho de WhatsApp» | El contenedor del Captador no está arriba o `NH_WORKER_INTERNAL_TOKEN` no coincide. |
| «Telegram no salió: sin chat de ops» | Nobody ha escrito al bot; el panel guarda el chat en `private_integrations`. |
| «Seguimientos solo en :30» | Los seguimientos de propietarios solo salen en minutos :30. |
| «No hay comprador activo con este teléfono exacto» | El número no está como comprador activo en el panel: no se escribe (protección). |
| Se queda en `pending` | Fallo transitorio (horario/gap/cupo): reintenta en el siguiente tick. |

---

## 7. Documentos relacionados

- `docs/PROMPT-M3-SANEAMIENTO-ALARMAS.md` — encargo M3.
- `docs/PROMPT-ALFREDO-AUTOMATIZACION-VPS.md` — automatización de Alfredo.
- `docs/BOTS-PANEL.md` — pestaña Bots del panel.
- `docs/CAPTADOR-EVENTOS-API.md` — contrato de `captador_eventos`.
