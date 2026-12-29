# Prompt DeepSeek (VPS Captador + NH) — Alfredo debe actualizar ficha comprador al milímetro

Copiar el bloque **«Orden para DeepSeek»** en Harness **Captador** (worker WA inbound Alfredo, línea ~3005). El panel NH ya expone API para persistir criterios; la fuga está en **no llamarla en cada respuesta del cliente**.

---

## Problema (operación)

Compradores contestan a Alfredo por WhatsApp con **zonas**, **presupuesto máximo** y requisitos. Alfredo sigue enviando recordatorios con **zonas viejas** (ej. Congrés/Gràcia cuando el cliente dijo **solo Les Corts**) o **importes** que no cuadran con lo dicho (ej. cliente **300.000 € máx.** → ficha debe **275.000 / 225.000**, no quedarse en otro rango).

**Causa habitual:** el inbound WA guarda el chat pero **no ejecuta** parse + PATCH en `compradores`. El enrich batch (`admin-enrich-alfredo-fichas`) además **solo rellena huecos** y no baja techo cuando el cliente reduce presupuesto.

---

## Reglas de negocio (obligatorias, sin excepción)

Tras **cada mensaje entrante** de un comprador identificado (`comprador_id` en NH):

1. **Zona buscada (`zona_buscada`)**  
   - Extraer **todos** los barrios/zonas que nombre el cliente (listas, «zona: …», «solo X», «busco en …»).  
   - **Sustituir** la zona anterior cuando el mensaje es corrección o lista nueva (no concatenar barrios de avisos anteriores).  
   - Patrones de reemplazo: *no me interesa*, *busco en la zona de*, *solo / solamente / únicamente*, *me interesa solamente piso en …*.  
   - Normalización: misma lógica que `lib/server/alfredo-comprador-parse.js` (+ barrios Sant Andreu, La Sagrera, Les Corts, etc.).

2. **Presupuesto máximo de compraventa (`presupuesto_max`)**  
   - Tomar el **máximo declarado** en el mensaje («presupuesto máximo 250», «300.000 € gastos incluidos», «hasta 275.000»).  
   - **Siempre actualizar** el techo aunque sea **menor** que el anterior.

3. **Regla de 50.000 € por debajo (`presupuesto_min`)**  
   - `presupuesto_min = max(40_000, presupuesto_max - 50_000)`  
   - Constante NH: `PRESUPUESTO_MARGEN_INFER = 50_000` (`comprador-infer-criterios.js`).  
   - Ejemplo: máx. **300.000 €** → min. **250.000 €** (ficha Celia: **275.000 / 225.000** si el techo operativo es 275.000 declarado por NH en aviso — el **declarado por cliente** manda).

4. **Otros criterios** si vienen en el texto: habitaciones, ascensor, terraza, exterior, planta (no bajo), tipo — pasar al patch.

5. **Notas**  
   - Añadir línea `[fecha] WhatsApp comprador: «…»` y, si aplica, `Ficha: zona … · presupuesto …` (igual que `alfredo-ficha-enrich.js`).

6. **No confundir intenciones**  
   - «No me interesa **ese** piso» / «ya lo vi» **≠** baja del aviso (Carlos: *no quitéis del aviso*).  
   - Clasificar `rechazo_piso` vs `baja_busqueda` vs `criterios` (ver `docs/PROMPT-M3-ALFREDO-RESPUESTAS-WA.md`).  
   - Solo `baja_busqueda` desactiva avisos; con `criterios` hay que **actualizar ficha** y seguir enviando con matching correcto.

---

## API NH (llamar en cada inbound con criterios)

**Producción:** `https://www.nuevahabitat.com/api/notify?__action=admin-alfredo-parse-comprador`

**Auth:** `Authorization: Bearer $NH_PANEL_API_KEY` (misma key que `admin-comprador-seguimiento-bot`).

**Body JSON:**

```json
{
  "comprador_id": "uuid-del-comprador",
  "text": "Texto literal del mensaje entrante WA (puede ser multilínea)",
  "dry_run": false
}
```

**Qué hace NH (repo `nuevahabitat`):**

- `parseWhatsappCompradorPatch(text)` → `alfredo-comprador-parse.js`
- `patchFromParsedAlfredoInbound` → **fuerza** techo, min −50k y zona (reemplazo cuando toca)
- PATCH Supabase `compradores` + notas

**Respuesta útil:** `{ ok, patch: { zona_buscada, presupuesto_max, presupuesto_min, … }, skipped?, parsed? }`

**Simular sin escribir:** `"dry_run": true`

**Si el parse no extrae nada:** igualmente `POST admin-comprador-seguimiento-bot` con el texto; revisar si hace falta ampliar `ZONE_MENTION_PATTERNS` / regex en NH.

---

## Orden para DeepSeek (copiar)

```
Objetivo: Cada vez que un comprador NH responde por WhatsApp a Alfredo (línea 3005),
la ficha en Supabase DEBE quedar alineada al milímetro con lo que escribió.

Tareas Captador (VPS /opt/captador):

1) Worker inbound WA comprador (después de identificar comprador_id por teléfono NH)

   a) Texto = cuerpo del mensaje (unir si varios bubbles < 2 min, mismo turno).

   b) POST https://www.nuevahabitat.com/api/notify?__action=admin-alfredo-parse-comprador
      Authorization: Bearer NH_PANEL_API_KEY
      { "comprador_id": "<uuid>", "text": "<texto literal>" }

   c) Si ok y patch con zona o presupuesto → KPI captador_eventos tipo wa_criterios_actualizados
      (entity comprador_id, payload resumen patch sin PII).

   d) POST admin-comprador-seguimiento-bot (comentario corto + agent alfredo, channel whatsapp).

   e) NO enviar recordatorio con zonas antiguas: plantillas deben leer zona_buscada TELEFÓNICA
      tras el parse, o regenerar texto desde NH GET comprador.

2) Clasificador de intención (antes o después del parse)

   - criterios / zona / presupuesto → siempre paso 1b.
   - rechazo_piso sin nuevos criterios → seguimiento-bot; NO dar de baja avisos.
   - baja_busqueda explícita → flag activo=false o flujo operador; NO mezclar con rechazo_piso.

3) Casos de prueba (obligatorio en staging)

   - «Me interesa solamente piso en Les Corts» → zona_buscada contiene Les Corts; NO Congrés/Gràcia viejos.
   - «Presupuesto máximo 250 aprox» + lista barrios (Sagrera, Sant Andreu…) → zona lista completa;
     presupuesto_max 250000; presupuesto_min 200000.
   - «300.000 € gastos incluidos» + Lesseps, Putxet… → max 300000; min 250000; zonas sustituidas.
   - Carlos: «no quitéis del aviso» tras rechazar pisos → activo/avisos SIN tocar; ficha sin borrar.

4) No duplicar parse en Captador si NH ya parsea: opcional parse local solo para reply_text;
   la fuente de verdad del PATCH es admin-alfredo-parse-comprador.

5) Si NH devuelve skipped sin patch pero el texto lleva € o barrios → abrir issue NH
   (ampliar alfredo-comprador-parse.js) con el texto real anonimizado.

Referencias código NH (rama main):

- lib/server/alfredo-comprador-parse.js — parseWhatsappCompradorPatch, parseZonasFromText
- lib/server/alfredo-ficha-enrich.js — enrichCompradorFromAlfredoInbound, patchFromParsedAlfredoInbound
- lib/server/comprador-presupuesto-prioridad.js — prioridad techo cuestionario WA
- lib/server/comprador-zona-prioridad.js — prioridad zona WA / 1er Idealista
- docs/SYNC-INFER-CRITERIOS.md, docs/SYNC-ALFREDO-FICHAS.md
```

---

## Ejemplos reales (anonimizados)

| Cliente dice | Ficha esperada |
|--------------|----------------|
| Solo Les Corts | `zona_buscada` → Les Corts (o Barcelona, Les Corts); quitar mezcla Congrés/Gràcia de plantillas |
| Presup. máx. 250k + barrios norte BCN | `presupuesto_max` 250000, `presupuesto_min` 200000, zonas listadas |
| 300k gastos incl. + Lesseps/Putxet/Sagrera… | max 300000, min 250000, zona = lista declarada |
| No quitar del aviso (solo rechaza 3 pisos) | sin `activo=false`; seguimiento en notas |

---

## Checklist entrega DeepSeek

- [ ] Hook inbound llama `admin-alfredo-parse-comprador` en **100 %** mensajes con `comprador_id`.
- [ ] Plantillas Alfredo de «recordatorio zona» leen criterios **después** de actualizar ficha (o desde API).
- [ ] Tests manuales con los 4 casos de arriba en panel Compradores.
- [ ] Logs sin filtrar teléfonos completos en producción.