# Alfredo · José · Javier en el panel

Los tres bots viven en el VPS **Captador** y escriben en la misma Supabase que `admin-panel.html`.

| Bot | Canal | Qué hace en el panel |
|-----|--------|----------------------|
| **José** | Kelify (auto) | Altas en **Seguimientos → Particulares** (`fuente=kelify`) |
| **Alfredo** | Telegram | **Compradores**, notas/cuestionarios, seguimientos por voz |
| **Javier** | Telegram 2ª línea (slot :15) | Mismo pipeline que José; **sin firma «Javier»** en BD |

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

## Pipeline manual

Dashboard → **↻ Pipeline bots** llama `admin-sync-captador-pipeline`:

1. Enriquecer fichas desde notas Alfredo  
2. Inferir criterios vacíos (regex/Gemini)

Opcional en body: `{ presupuesto: true }` para sync Idealista.

## Cuestionario ingeniero Captador

`docs/CAPTADOR-PREGUNTAS-INGENIERO.md` — rellenar desde VPS para cerrar huecos (sobre todo **Javier**).

## Compatibles Kelify

En cada particular con precio: badge **🎯 N** + botón **Compatibles** (misma lógica que post-publicación).

## Roadmap panel (siguiente iteración)

- Webhook actividad Captador → feed en tiempo real.
- Filtro «Solo bots» en compradores y seguimientos.
- KPI por bot en **Estadísticas**.