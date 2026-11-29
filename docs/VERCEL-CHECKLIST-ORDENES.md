# Vercel — checklist (copiar/pegar; el agente no tiene acceso a tu cuenta)

**Solo si quieres que el panel mande Telegram directo** (opcional; con M3 basta el evento `hoy_toca` + `message`).

## Obligatorio (ya debería estar)

- `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`
- `CRON_SECRET` (crons)
- `NH_PANEL_API_KEY` (VPS → panel)

## Alfredo panel → Telegram (opcional)

| Variable | Valor |
|----------|--------|
| `ALFREDO_TELEGRAM_BOT_TOKEN` | Token `@Alfredo_nuevahabitat_bot` |
| `ALFREDO_OPS_CHAT_ID` | Chat donde recibes alarmas (privado o grupo) |

Alternativa nombres: `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID`.

**Redeploy** tras guardar.

## Sin tocar Vercel

- Botón **Hoy toca** → modal en panel + evento `captador_eventos` con texto en `payload.message` → **M3** lo reenvía a Telegram.

## WA pisos nuevos / rebaja

No requiere env nueva: eventos `panel_dispatch_wa`. Worker **M3** obligatorio.