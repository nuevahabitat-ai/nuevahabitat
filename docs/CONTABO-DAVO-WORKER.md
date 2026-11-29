# Contabo VPS — Davo (Captador)

**Servidor:** `75.119.130.152` (Contabo · user `root`).

El panel NH **no envía WhatsApp**. Este VPS **sí**.

## Servicios que tienen que correr

| Proceso | Qué hace |
|---------|-----------|
| **Captador** (ya) | Kelify, José/Javier, Alfredo cron, cuestionarios WA |
| **`nh-panel-worker`** (nuevo) | Poll `panel_dispatch_wa` + `hoy_toca_compradores` |

## Worker nuevo — lógica mínima

```
cada 90s:
  poll Supabase captador_eventos
    tipo IN ('panel_dispatch_wa', 'telegram_comando')
    AND processed_at IS NULL   -- o tabla local de ids vistos

  panel_dispatch_wa:
    for msg in payload.messages:
      si ya existe comprador_inmueble_wa_avisos → skip
      respetar cooldown WA (mismos topes que Captador)
      enviar WA (línea Alfredo 3005 salvo agent=javier)
      POST NH admin-comprador-seguimiento-bot
      INSERT comprador_inmueble_wa_avisos
      POST NH captador-events wa_comprador
    marcar evento procesado

  telegram_comando + intent hoy_toca_compradores:
    enviar payload.message al chat ops (mismo que alarmas vencidas)
```

## Variables en el VPS (`.env` del worker)

```bash
NH_PANEL_API_KEY=...          # igual que Vercel
NH_BASE_URL=https://www.nuevahabitat.com
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=... # solo si poll directo a Postgres REST

# Ya en Captador hoy:
ALFREDO_TELEGRAM_BOT_TOKEN=...
# Chat ops: mismo que usáis para "alarmas vencidas" (guardado en código Captador)
```

## NH API (sin 13ª función Vercel)

| Acción | URL |
|--------|-----|
| Ingesta eventos | `POST /api/captador-events` |
| Seguimiento post-WA | `POST /api/notify?__action=admin-comprador-seguimiento-bot` |

Header: `Authorization: Bearer $NH_PANEL_API_KEY`

## systemd (ejemplo)

```ini
[Unit]
Description=NH panel dispatch worker
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/captador
EnvironmentFile=/opt/captador/.env
ExecStart=/usr/bin/node workers/nh-panel-dispatch.js
Restart=always
RestartSec=30

[Install]
WantedBy=multi-user.target
```

## Prueba en 5 minutos

1. Panel → Compradores → **Hoy toca → Alfredo**
2. En VPS: `journalctl -u nh-panel-worker -f`
3. Telegram debe mostrar la lista; Supabase `captador_eventos` con `hoy_toca`
4. Panel → publicar inmueble → **Encolar Alfredo** → debe salir WA a 1 comprador de prueba (teléfono interno)

## Firewall Contabo

- Salida **443** (NH + Telegram + Meta WA)
- Entrada: solo SSH (22) desde IP fija si podéis

## Doc detalle WA

`docs/PROMPT-ALFREDO-AUTOMATIZACION-VPS.md`