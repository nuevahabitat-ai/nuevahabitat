# Preguntas para el ingeniero Captador (Alfredo · José · Javier)

**Objetivo:** alinear el panel NH con lo que los bots ya hacen en VPS y lo que planeáis, sin romper contratos (`nh-panel.ts`, APIs).

Responder en este doc, en un issue o por Slack. Con las respuestas implementamos sync/auto en Vercel.

---

## 1. Javier (no documentado en repo NH)

1. ¿Qué bot/usuario es Javier (`@…_bot`, WhatsApp, voz)?
2. ¿Qué tablas toca? (`vendedores`, `particulares`, `compradores`, otras)
3. ¿Formato de comentarios en seguimientos? (prefijo fijo para detectarlo en panel)
4. ¿Usa `NH_PANEL_API_KEY`, service role directo, u otro?

---

## 2. José — Kelify

1. ¿Sigue el slot **9:00–20:00 / 30 min / 1 listing**?
2. ¿Texto exacto de `particulares_seguimientos` al crear/actualizar? (panel muestra badge «José»)
3. ¿Cuándo llama a `POST /api/import-particular` vs insert directo Supabase?
4. ¿Planeáis migrar a `POST /api/particulares` autenticado? ¿Shape del body?
5. ¿Campos que a veces faltan y queréis ver resaltados en panel (teléfono, imagen)?

---

## 3. Alfredo — Telegram

1. ¿Comandos/intents nuevos desde la última sync de `captador-shared`?
2. `appendCompradorNota` — ¿siempre actualiza `ultimo_contacto_at` + alarma +14d?
3. `registerParticularSeguimiento` — ¿estados que usa más (`contactado`, `visita`…)?
4. ¿Cuestionario comprador: dónde queda la respuesta cruda (solo `notas` o otro campo)?
5. ¿Alfredo debería llamar `admin-infer-comprador-criterios` tras cada alta? ¿Lo haríais en VPS o preferís cron NH?

---

## 4. Compatibles comprador ↔ particular

1. ¿Captador ya tiene `findCompatiblesForSeguimiento`? ¿Misma lógica que `js/comprador-matching.js`?
2. ¿Queréis que José notifique Telegram si hay ≥N compatibles al insertar Kelify?
3. ¿IDs en `comprador_inmueble_wa_avisos` con `particular_id` — flujo oficial post-WA?

---

## 5. Automatizaciones NH propuestas (confirmar sí/no)

| Acción | Frecuencia | Descripción |
|--------|------------|-------------|
| `admin-sync-captador-pipeline` | 1×/noche | Enriquecer notas Alfredo + inferir criterios vacíos |
| `admin-enrich-alfredo-fichas` | Tras Excel/import | Ya existe en panel |
| `admin-sync-presupuesto-compradores` | 1×/día | Precio Idealista → presupuesto (cron Hobby) |
| Webhook actividad VPS → NH | Evento | Feed dashboard sin polling (necesita URL + secret) |

¿Cuáles conviene activar ya?

---

## 6. Contratos API (confirmar sin cambios)

- `GET/POST /api/compradores` (Bearer)
- `GET /api/particulares?mode=activos|alarmas|hoy`
- `POST /api/import-particular` (sin auth)
- Variables: `NH_PANEL_API_KEY`, `NH_SUPABASE_URL`, `NH_SUPABASE_SERVICE_KEY` en `/opt/captador/.env`

¿Versión mínima de Captador en VPS que corre hoy? (commit o fecha)

---

## 7. Entrega

Por favor incluid:
- Fragmentos de código (rutas en `Captador/packages/shared/src/nh-panel.ts`)
- Ejemplo JSON real de alta comprador y de seguimiento particular
- Si Javier comparte código con Alfredo o es worker aparte

**Contacto panel:** cambios en `admin-panel.html`, `api/notify.js`, `docs/BOTS-PANEL.md`.