# Cron pipeline Captador → NH

Tras cada noche (notas Alfredo en VPS), NH enriquece columnas e infiere criterios.

## Endpoint

```
POST https://www.nuevahabitat.com/api/cron-captador-pipeline
Authorization: Bearer $CRON_SECRET
```

Equivale a `__action=cron-captador-pipeline` en `/api/notify`.

## Qué hace

1. `enrichAllCompradoresFromNotas` — cuestionarios en `notas`
2. `inferAllCompradoresCriterios` — rellena huecos estructurados

## Manual (panel)

Dashboard → **↻ Pipeline bots** (JWT admin).

## cron-job.org (Hobby)

Ejemplo: **04:30 Europe/Madrid** diario (tras extracción nocturna).

No añadir segundo cron en `vercel.json` Hobby si ya usáis presupuesto cada 2h.