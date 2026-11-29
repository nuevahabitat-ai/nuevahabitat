# Órdenes Alfredo desde panel — variables Vercel

Si ves *«Telegram falló: ALFREDO_TELEGRAM_BOT_TOKEN…»*, la **orden sí se generó** (lista + evento VPS), pero **no llega al móvil** hasta configurar:

| Variable | Uso |
|----------|-----|
| `ALFREDO_TELEGRAM_BOT_TOKEN` | Mismo token que bot Alfredo (o `TELEGRAM_BOT_TOKEN`) |
| `ALFREDO_OPS_CHAT_ID` | Chat de Daniel/ops donde recibir «Hoy toca» (o `CAPTADOR_OPS_CHAT_ID`, `TELEGRAM_CHAT_ID`) |

**WhatsApp a compradores** no sale del panel: hace falta evento `panel_dispatch_wa` + worker **M3** en VPS.

Tras guardar en Vercel → **redeploy** del proyecto.