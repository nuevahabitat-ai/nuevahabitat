# Inferir criterios compradores (pisos consultados)

Rellena `presupuesto_max`, `presupuesto_min` (migración `068`) y criterios derivados del interés Idealista / NH en notas.

## CLI local (recomendado)

Con service role en `.env.local`:

```bash
node scripts/sync-infer-compradores.mjs
node scripts/sync-infer-compradores.mjs --dry-run
```

Variables: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (también acepta `SUPABASE_SERVICE_ROLE` o `NH_SUPABASE_SERVICE_KEY`).

### Sin key local — VPS Captador

Si la key vive en el VPS (`/opt/captador/.env` → `NH_SUPABASE_SERVICE_KEY`), un solo comando descarga la key al `.env.local` y lanza la inferencia:

```bash
python scripts/run-infer-from-vps-env.py --write-env
```

Requiere `VPS_HOST`, `VPS_PASS` en `D:\Proyectos\Captador\.env` (gitignored).

Solo ejecutar sin escribir `.env.local`:

```bash
python scripts/run-infer-from-vps-env.py
```

## Panel / API

`POST /api/notify?__action=admin-infer-comprador-criterios`

- Un comprador: `{ "compradorId": "uuid" }`
- Todos (límite servidor): sin id o desde el botón «Criterios desde pisos» en compradores.

## Reglas

- **Orden de techo** (`comprador-presupuesto-prioridad.js`): (1) última respuesta con presupuesto en **cuestionario Alfredo** / `WhatsApp comprador:` / `Ficha:` en notas o mensaje de interés; (2) si no hay, **primer lead Idealista** (cronológico en notas o `comprador_inmueble_interes`). **Mínimo** = techo − 50 000 € (`PRESUPUESTO_MARGEN_INFER`).
- **Orden de zona** (`comprador-zona-prioridad.js`): misma prioridad (1) última zona declarada por el cliente — p. ej. «busco en la zona de Sant Andreu»; (2) **primer lead Idealista** (barrio del anuncio, sin dirección postal). La inferencia **no concatena** barrios de todos los pisos que haya mirado después. Recalcular fichas infladas: `--recalc-zona` en `sync-infer-compradores.mjs`.
- Import Idealista y `patchFromIdealistaInterests` usan esa prioridad (no el mínimo de todos los anuncios del Excel si el primero fue otro precio).
- No se usan precios de filas José/Kelify ni avisos «WhatsApp piso NH-…» en notas.
- Auditoría: `node scripts/audit-presupuesto-compradores.mjs`; corrección masiva: `--recalc-presupuesto` en `sync-infer-compradores.mjs`.
- Recalcular fichas infladas: `node scripts/sync-infer-compradores.mjs --recalc-presupuesto` (baja `presupuesto_max` cuando la inferencia corregida es menor).
- Los cruces cualificados/WA usan como **techo operativo** el **`presupuesto_max`** de ficha (import Idealista / inferencia). El modal de avisos arranca en **Excelente (≥ 88)**.
- **Salvaguarda servidor** (`comprador-presupuesto-guard.js`): los PATCH automáticos **no pueden subir** `presupuesto_max` salvo alta nueva en import Idealista; respetan «máximo» declarado en notas.
- Compradores sin precio en interés/notas/inmueble vinculado quedan en `skipped` (vincular `idealista_id` en `inmuebles` mejora cobertura).
