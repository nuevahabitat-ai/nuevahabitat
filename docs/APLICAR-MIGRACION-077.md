# Migración 077 — obligatoria para cola con prioridad

**Síntoma sin 077:** `Could not find the 'prioridad' column` en ingest (el panel degrada a modo legado sin prioridad hasta que apliques esto).

## Pasos (2 min)

1. [Supabase](https://supabase.com/dashboard) → proyecto NH → **SQL Editor** → **New query**
2. Pegar el contenido de `supabase/migrations/077_captador_eventos_prioridad.sql`
3. **Run**
4. Comprobar: en Table Editor → `captador_eventos` deben verse columnas `prioridad`, `status`, `attempts`, `processed_at`

## Verificación rápida

Tras deploy, desde el panel **Bots** o con curl ingest de prueba, los eventos nuevos deben tener `prioridad` (no 500).

El autopilot VPS puede usar `CRON_SECRET` **o** `NH_PANEL_API_KEY` (misma clave que Captador para `/api/captador-events`).