# Prompt DeepSeek (VPS Captador) — Máximo volumen Kelify + teléfonos + primer contacto

Copiar y pegar en Harness **Captador** cuando el objetivo es **más pisos en el panel NH** y **más primeros WhatsApp a particulares**, no solo subir páginas/slot sin medir teléfonos.

**Contexto dic 2025:** el cuello de botella no es solo “cuántas fichas se scrapean”, sino **cuántas llegan a Supabase con `telefono` válido** y **cuántas disparan primer WA** (outbound-log / panel → Bots → Contactos WA). Semana actual de referencia: ~20 envíos/mes con picos de 7/día — hay margen si el embudo Kelify → tel → ficha → WA mejora.

---

## Mensaje para DeepSeek (copiar desde aquí)

```
Objetivo de negocio (prioridad #1):
Cada día extraer el MÁXIMO de anuncios Kelify útiles para Nova Habitat, con foco en 
particulares con TELÉFONO móvil español (+34…) para:
  1) Ficha en panel NH (particulares, fuente kelify, estado nuevo/contactado)
  2) Primer contacto WhatsApp (José/Javier) + seguimiento en particulares_seguimientos
  3) KPI medible en panel: Bots → Estadísticas → WhatsApp → pipeline importación

NO optimizar solo “pisos recientes frescos”. Combinar:
  A) RECIENTES — novedades en listado (máxima frescura, primeros en llamar)
  B) PROFUNDIDAD — más páginas + banda 0–60d (o más) de anuncios aún vivos sin ficha NH 
     o sin teléfono resuelto (segunda pasada / re-scrape)

Métricas diarias obligatorias (informe Telegram /informe o log estructurado):
  - kelify_urls_descubiertas
  - kelify_fichas_parseadas
  - kelify_con_telefono (antes de upsert NH)
  - nh_upsert_particulares_nuevos | actualizados
  - nh_con_telefono_post_upsert (campo telefono en Supabase)
  - primer_wa_encolados | primer_wa_enviados (José/Javier, categoría primer_contacto)
  - pendientes_sin_tel (cola retry)
  - fallos_phone_paywall | fallos_403_relay | fallos_login_kelify

El éxito del día = nh_con_telefono_post_upsert y primer_wa_enviados, NO solo JOSE_PER_SLOT_LIMIT alto.

---

## Pipeline técnico (mantener / endurecer)

### 1) Descubrimiento listados Kelify
- Listados particulares por ciudad/zona (Barcelona y área metropolitana acordada).
- José slot :00, Javier :15 — mismo pipeline, mismos límites por bot.
- Aumentar páginas por pasada solo si NO baja el % con teléfono (vigilar ratio).

### 2) Ficha + TELÉFONO (crítico — muchos anuncios fallan aquí)
Kelify bloquea IP del VPS → usar relay panel NH (IP Vercel OK):

  POST https://www.nuevahabitat.com/api/notify?__action=kelify-relay
  Content-Type: application/json

  Modo ficha (recomendado — devuelve data parseada + teléfono si se resuelve):
  {
    "mode": "ficha",
    "url": "https://kelify.com/venta/pisos/...",
    "email": "<KELIFY_USER>",
    "password": "<KELIFY_PASS>"
  }

  El relay:
  - Hace login Kelify si hay credenciales
  - Resuelve teléfono vía enlace WhatsApp /out/ → wa.me (resolveKelifyPhone)
  - Inyecta <a href="tel:..."> para compatibilidad con parser scraper legacy
  - Devuelve data: titulo, precio, m2, habitaciones, telefono, barrio, imagen_url, …

  Modo html: si el scraper local sigue siendo necesario, pedir HTML con sesión logada.

  SIEMPRE que una ficha no traiga teléfono en el primer intento:
  - Reintentar con relay mode ficha + credenciales (no descartar la URL)
  - Segunda pasada en cola phone_retry (prioridad menor que recientes)
  - Registrar motivo: paywall | sin_boton_wa | parse_fail | dedupe

### 3) Enriquecimiento NH (antes de Supabase)
  POST https://www.nuevahabitat.com/api/import-particular
  { "url": "https://kelify.com/venta/..." }
  (sin auth — mismo parser que el panel Importar datos)

  Usar syncNhParticularFromKelifyLead() como hoy:
  - Upsert particulares por url (índice único — no duplicar)
  - fuente=kelify, estado inicial nuevo
  - particulares_seguimientos: "Importado automáticamente por José (Kelify)" (+ → juan|daniel si aplica)
  - captador_eventos: kelify_nuevo con payload { url, telefono_presente: true/false }

  Regla: CREAR ficha aunque falte teléfono (para no perder el piso), pero marcar 
  payload.sin_telefono=true y meter en cola de re-scrape teléfono.

### 4) Primer contacto WhatsApp (cuando hay teléfono)
Horario envío 09:00–20:00 Europe/Madrid (extracción puede ser más amplia, p. ej. 6–23).

Al obtener teléfono válido (9+ dígitos, no líneas 900):
  - Encolar panel_dispatch_wa agent jose|javier (kind primer_contacto / first_contact)
  - Texto: presentación Nueva Hábitat + zona del anuncio + "¿sigue en venta?"
  - Tras envío OK: wa_propietario con agent correcto, outbound-log (643 Javier / José según línea)
  - particulares_seguimientos + estado contactado cuando corresponda

No esperar al siguiente día si hay hueco en cola WA dentro del horario.

### 5) Dedupe y calidad
  - No insertar dos filas misma url Kelify
  - No primer WA si ya hubo primer_contacto a ese particular_id/tel en últimos N días (configurable)
  - Ignorar teléfonos genéricos/portales si el parser los detecta
  - Mantener topes Meta/guard por línea — si se alcanza, seguir extrayendo y encolando para mañana

---

## Ajustes de volumen (coherentes con cambios VPS recientes)

Si ya subiste JOSE_PER_SLOT_LIMIT (p. ej. 4→10), banda 0–60d, páginas José/Javier 30:
  → BIEN para catálogo, pero medir ratio teléfono.

Propuesta adicional si el ratio tel < 40%:
  1) Obligar relay mode ficha con login en TODA ficha nueva (no solo HTML anónimo VPS)
  2) Worker phone_retry cada hora: particulares kelify sin telefono últimos 60d
  3) Pasada "recientes" cada 5 min independiente del slot profundo (ya ampliada a 20)
  4) Paralelismo: scrape I/O bound → no bloquear WA worker; colas separadas extract vs dispatch

Metas orientativas (iterar con datos reales):
  - ≥ 15–30 fichas NH nuevas/día con teléfono en días laborables
  - ≥ 10–20 primeros WA/día combinados José+Javier (dentro de límites Meta)
  - Ratio kelify_con_telefono / kelify_fichas_parseadas ≥ 50% con login relay

---

## Verificación panel Daniel

- Seguimientos → Particulares: filtro Kelify, contar altas del día
- Bots → Estadísticas → WhatsApp: pipeline importación (importados con tel → primer WA)
- Bots → Contactos WA: Motivo "Primer contacto", Bot José/Javier
- Supabase: particulares.fuente=kelify AND telefono IS NOT NULL AND created_at hoy

---

## Fuera de alcance (no perder tiempo)

- Recalcular compatibles compradores en scrape (eso es Alfredo / matching NH)
- Rebajas compradores (otro prompt: PROMPT-DEEPSEEK-REBAJA-AUDIENCIA-ALFREDO.md)

Archivos referencia Captador/NH:
  packages/shared/src/nh-panel.ts → syncNhParticularFromKelifyLead
  PROMPT-INTEGRACION-CAPTADOR.md, docs/CAPTADOR-RESPUESTAS-VPS.md
  NH api/_kelify-relay.js (resolveKelifyPhone, injectKelifyPhone)
```

---

## Panel NH (Daniel)

- **Kelify relay** ya en producción: mejora teléfono sin tocar IP del VPS.
- **Importar datos** y badge Kelify en particulares confirman fichas.
- Si el informe VPS solo cuenta **envíos WA** (22/mes), pedir a Captador el **embudo completo** arriba.

Ver también: `docs/PROMPT-DEEPSEEK-REBAJA-AUDIENCIA-ALFREDO.md`, `PROMPT-INTEGRACION-CAPTADOR.md`.