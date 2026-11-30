# Visitas y Google Calendar — configuración simple

Un solo flujo recomendado. **No uses OAuth Playground** salvo emergencia.

## Opción 1 — OAuth con un botón (recomendada)

### Una vez en Google Cloud

1. Cliente OAuth **Web** `nuevahabitat`.
2. **Authorized redirect URI:** `https://www.nuevahabitat.com/api/google-calendar-oauth`
3. Copia el **Client secret** (`GOCSPX-…`).

### Una vez en Vercel (Production)

| Variable | Valor |
|----------|--------|
| `GOOGLE_CLIENT_SECRET` | El secret de arriba (sin comillas) |

Opcional: `GOOGLE_CALENDAR_ID` = `admin.nuevahabitat@gmail.com`

Redeploy Production.

### Una vez en el panel

1. **Inmuebles → Visitas**
2. Si no hay secret en Vercel: pega el secret en el recuadro y **Guardar secret**
3. **Conectar con Google** (sesión `admin.nuevahabitat@gmail.com`)
4. **Sincronizar calendario**
5. Pestaña **Últimos meses** o **Todas** (no solo «Hoy») para ver citas antiguas

El refresh token queda en Supabase (`private_integrations`). Migración: `062_private_integrations.sql`.

### Si falla

| Error | Acción |
|-------|--------|
| `invalid_client` / secret inválido | Secret nuevo en Cloud → Vercel → redeploy. Quita `GOOGLE_REFRESH_TOKEN` viejo de Vercel si existe. |
| `Falta autorizar Google` | Falta pulsar **Conectar con Google** tras guardar el secret. |
| `invalid_grant` | Visitas → guardar secret correcto → Conectar con Google otra vez. |

---

## Opción 2 — Cuenta de servicio (sin botón OAuth)

1. Google Cloud → **Service account** → JSON.
2. Google Calendar de `admin.nuevahabitat@gmail.com` → **Compartir** con `…@….iam.gserviceaccount.com` → **Modificar eventos**.
3. Vercel Production: una variable `GOOGLE_SERVICE_ACCOUNT_JSON` (JSON en una línea).
4. **Elimina** de Vercel las variables OAuth rotas (`GOOGLE_REFRESH_TOKEN`, etc.) para no mezclar.
5. Redeploy → Visitas → **Sincronizar**.

Invitaciones por email a clientes pueden ser más limitadas que con OAuth de usuario.

---

## Qué hace el sync

- **Importa** eventos del calendario del equipo (ventana ~180 días atrás, 120 adelante).
- **Exporta** visitas del panel que aún no tienen marcador `[gcal:…]`.

Código: `lib/server/google-calendar.js`, `lib/server/visitas-api.js`, UI: `js/admin-visitas-gcal.js`.

Guía detallada legacy: `docs/SETUP-GOOGLE-CALENDAR-VISITAS.md`.