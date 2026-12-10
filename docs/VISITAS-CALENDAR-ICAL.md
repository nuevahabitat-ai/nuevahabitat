# Visitas en el panel — enlace iCal (sin OAuth)

Para que las citas que creas en **Google Calendar** (o **Zoho** de Juan/Daniel) aparezcan en **Admin → Visitas**:

## Google Calendar (`admin.nuevahabitat@gmail.com`)

1. Abre [Google Calendar](https://calendar.google.com) con la cuenta del calendario del equipo.
2. A la izquierda, clic en los **tres puntos** del calendario → **Configuración y compartir**.
3. Baja a **Integrar calendario**.
4. Copia **Dirección secreta en formato iCal** (empieza por `https://calendar.google.com/calendar/ical/...`).
5. En [admin-panel → Visitas](https://www.nuevahabitat.com/admin-panel#visitas), pégala en **Google Calendar (principal)** → **Guardar y sincronizar**.

Cada cita nueva en ese calendario se importa al pulsar **Sincronizar calendario** (o al entrar en Visitas).

## Zoho (juan@ / daniel@)

En Zoho Calendar: configuración del calendario → URL de suscripción / **iCal** (HTTPS). Pega cada URL en el campo correspondiente del panel.

## Notas

- No hace falta `GOOGLE_CLIENT_SECRET`, Playground ni Vercel para **importar** citas.
- Las URLs son secretas: solo admins del panel las guardan en Supabase (`private_integrations.calendar_ical_feeds`).
- OAuth (sección «Avanzado») solo si quieres **exportar** visitas creadas en el panel hacia Google Calendar.

Opcional en Vercel: `GOOGLE_CALENDAR_ICAL_URL` con una sola URL iCal (misma función que el campo Google del panel).