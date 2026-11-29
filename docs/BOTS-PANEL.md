# Alfredo · José · Javier en el panel

Los tres bots viven en el VPS **Captador** y escriben en la misma Supabase que `admin-panel.html`.

| Bot | Canal | Qué hace en el panel |
|-----|--------|----------------------|
| **José** | Kelify (auto) | Altas en **Seguimientos → Particulares** (`fuente=kelify`) |
| **Alfredo** | Telegram | **Compradores**, notas/cuestionarios, seguimientos por voz |
| **Javier** | Voz / WA (Captador) | Seguimientos de **operaciones** y propietarios |

## Dónde verlos

1. **Dashboard** — tarjeta **Equipo bots · Captador**: actividad 7 días + accesos rápidos.
2. **Badges** — en listas de compradores, particulares y seguimientos cuando el origen es detectable (Kelify, notas Alfredo, comentario con nombre del bot).
3. **Compradores** — botón **↻ Cuestionarios Alfredo** (enriquece fichas desde notas).

## APIs que no conviene romper

Ver `.cursor/rules/captador-integracion.mdc` y `PROMPT-INTEGRACION-CAPTADOR.md`.

## Mejoras habituales (alineadas con bots)

- Filtro **Kelify** en particulares (atajo desde Dashboard).
- **Importar datos** → `POST /api/import-particular` (José).
- **Inferir criterios** / presupuesto desde Idealista (compradores Alfredo + Excel).
- Alarmas de seguimiento (`ultimo_contacto_at` / `proxima_alarma_at`) — lo mismo que usan en voz.

## Roadmap panel (siguiente iteración)

- Webhook ligero de actividad Captador → feed en tiempo real (sin nueva función Vercel).
- Filtro «Solo bots» en compradores y seguimientos.
- KPI por bot en **Estadísticas**.