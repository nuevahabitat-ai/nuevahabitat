# Órdenes Alfredo — sin configuración manual

1. **Hoy toca** en panel → Telegram directo si el webhook Alfredo ya tiene token + cualquier mensaje tuyo al bot (guarda `chat_id` en `private_integrations`).
2. Siempre: evento `hoy_toca_compradores` con texto completo (VPS puede reenviar).
3. **WA** nuevos pisos / rebaja → `panel_dispatch_wa` (worker VPS).

**No hace falta** `ALFREDO_OPS_CHAT_ID` en Vercel si alguna vez escribiste al bot Alfredo tras el deploy.