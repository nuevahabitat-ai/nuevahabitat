# Google Calendar ↔ Visitas (forma estándar)

**Un solo flujo en el panel** — sin OAuth Playground y sin variables `GOOGLE_*` en Vercel (evitan credenciales mezcladas).

## Requisitos (una vez)

1. **Supabase** — SQL Editor → ejecutar `supabase/migrations/062_private_integrations.sql`.
2. **Google Cloud** — APIs & Services:
   - Activar **Google Calendar API**.
   - Cliente OAuth **Web** `nuevahabitat`.
   - **Authorized redirect URI:**  
     `https://www.nuevahabitat.com/api/google-calendar-oauth`
   - Copiar el **Client secret** (`GOCSPX-…`).

## Conectar (2 pasos en el panel)

1. [Admin → Visitas](https://www.nuevahabitat.com/admin-panel#visitas).
2. Pega el **Client secret** → **Guardar secret**.
3. **Conectar con Google** → sesión **`admin.nuevahabitat@gmail.com`** → Aceptar permiso de Calendar.
4. **Sincronizar calendario** (pestaña «Últimos meses» o «Todas» si las citas son antiguas).

El refresh token queda en Supabase (`private_integrations`). No hace falta redeploy en Vercel.

## Reconectar

Si Google revoca el acceso o cambias el Client secret:

1. Visitas → pega el secret nuevo → **Guardar secret**.
2. **Conectar con Google** otra vez (consent).

Opcional: en [Google Account → apps de terceros](https://myaccount.google.com/permissions) revoca «nuevahabitat» antes de repetir el paso 2.

## Limpiar credenciales viejas (recomendado si hubo errores)

En **Vercel → Environment Variables (Production)** elimina si existen:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REFRESH_TOKEN`
- `GOOGLE_CALENDAR_ID`

Luego usa solo el panel. Tras un cambio accidental en Vercel, **Redeploy** para que no queden restos en memoria.

## Alternativa avanzada (opcional)

**Cuenta de servicio:** una variable `GOOGLE_SERVICE_ACCOUNT_JSON` en Vercel + compartir el calendario con el email `…@….iam.gserviceaccount.com` (permiso modificar eventos). El código la usa si está definida; no mezcles con OAuth del panel.

## Fallos frecuentes

| Síntoma | Qué hacer |
|--------|-----------|
| `client secret is invalid` | Secret distinto al del cliente OAuth en Cloud → copiar de nuevo y **Guardar secret** |
| `invalid_grant` | **Conectar con Google** de nuevo |
| Sync OK pero tabla vacía en «Hoy» | Usar **Últimos meses** / **Todas** |
| «Falta GOOGLE_CLIENT_SECRET» al conectar | **Guardar secret** en el panel antes del botón |