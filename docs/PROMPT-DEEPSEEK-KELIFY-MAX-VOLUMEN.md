# Prompt DeepSeek (VPS Captador) — Máximo volumen Kelify + teléfonos + primer contacto

Copiar y pegar en Harness **Captador** cuando el objetivo es **más pisos en el panel NH** y **más primeros WhatsApp a particulares**, no solo subir páginas/slot sin medir teléfonos.

---

## Estado acordado (dic 2025 — producción)

| Pieza | Estado |
|-------|--------|
| Relay **`mode: "ficha"`** (teléfono `/out/` → `wa.me` + datos estructurados) | ✅ NH + Captador en vivo |
| Guarda paywall: si relay trae teléfono, **no descartar** el lead | ✅ |
| Multiciudad, 10 fichas/turno, banda 0–60d, 30 páginas, recientes 20 | ✅ |
| Primer WA + `particulares_seguimientos` | ✅ |
| Upsert NH **sin teléfono** + `kelify_nuevo.sin_telefono` | ✅ Captador |
| **Cola `phone_retry`** (re-scrape horario, 60d, ficha+login) | ✅ Captador |
| **Métricas diarias** + `/informe` Telegram (`fallos_login_kelify`, `telefono_via`) | ✅ Captador |
| **Idealista navegador** (solo si veredicto 7d) | 📋 [REGLA-IDEALISTA-NAVEGADOR.md](./REGLA-IDEALISTA-NAVEGADOR.md) — 50 % / mín. 10 |

**Dato medido (relay ficha en prueba):** ~**20–25 %** de fichas traen teléfono en la **primera pasada**. El paywall no es solo login: en muchos anuncios **no hay número** (sin botón WA / sin `/out/`). Por eso metas tipo “50 % con tel” o “15–30 con tel/día solo scrapeando Kelify” **no son realistas**.

**KPIs realistas (volumen actual):**

- **5–10 particulares/día con teléfono** (primera pasada + retry)
- Muchas fichas **sin tel** guardadas en NH + cola `phone_retry` (no perder URL)
- Ratio primera pasada: **~20 %** con tel; sube con reintentos cuando el anunciante publica el número

**Orden de implementación en Captador:** (1) **métricas diarias** (embudo en log + `/informe`), (2) **`phone_retry` horaria**, (3) **upsert sin tel** + evento `kelify_nuevo` con `sin_telefono: true` si aún falta en algún path.

---

## Orden corta para DeepSeek (copiar)

```
Prioridad acordada con NH:

1) Métricas diarias (log JSON + /informe Telegram):
   kelify_urls_descubiertas, kelify_fichas_parseadas, kelify_con_telefono,
   nh_upsert_nuevos, nh_upsert_actualizados, nh_con_telefono_post_upsert,
   primer_wa_encolados, primer_wa_enviados, pendientes_sin_tel (cola retry),
   fallos_phone_paywall, fallos_403_relay, fallos_login_kelify

2) Cola phone_retry: cada hora, re-scrape relay mode ficha+login de particulares
   kelify sin telefono (últimos 60d en Supabase). Si aparece tel → upsert + primer WA.

3) Siempre upsert NH aunque falte telefono; captador_eventos kelify_nuevo con
   telefono_presente: false, sin_telefono: true. NH mantiene relay ficha en producción.

KPIs realistas: ~20% con tel en 1ª pasada; objetivo 5–10/día con tel + cola retry.
```

---

## Mensaje largo (referencia)

```
Objetivo de negocio (prioridad #1):
Máximo anuncios Kelify útiles en panel NH, con foco en TELÉFONO (+34…) para:
  1) Ficha particulares (fuente kelify)
  2) Primer contacto WhatsApp José/Javier + particulares_seguimientos
  3) Embudo visible: panel Bots → Estadísticas → WhatsApp → pipeline importación

Combinar RECIENTES (frescura) + PROFUNDIDAD (0–60d, re-scrape sin tel).

Éxito del día = nh_con_telefono_post_upsert + primer_wa_enviados, NO solo fichas scrapeadas.

---

Pipeline técnico

### Relay NH (obligatorio en VPS para ficha)
POST https://www.nuevahabitat.com/api/notify?__action=kelify-relay
{ "mode": "ficha", "url": "https://kelify.com/venta/...", "email": "...", "password": "..." }

Cadena de teléfono en relay (dic 2025):
1) `tel:` en HTML · 2) botón ya revelado (+34 en `#property-reveal-phone-*`) ·
3) enlace /out/ **WhatsApp** → wa.me · 4) **Fotocasa** · 5) **Idealista** · 6) **Habitaclia**
   (Kelify «Encontrado en …» o botón «Contactar por idealista» → mismo `/out/`)

Respuesta `data.telefono_via`: `tel_href` | `revealed_button` | `whatsapp_out` |
`fotocasa_out` | `idealista_out` | `habitaclia_out`

**Dos UI en Kelify (dic 2025):**
- **Fotocasa / mixto:** «Ver teléfono» + WhatsApp → clic en Kelify revela +34 en el botón.
- **Solo Idealista:** botón rosa «Contactar por idealista» → redirige; el tel suele estar
  solo en idealista.com tras «Ver teléfono» allí (no en Kelify).

**Captador (Playwright):**

_A) Ficha Kelify con «Ver teléfono» (Fotocasa, etc.):_
```js
const reveal = page.locator('[id^="property-reveal-phone-"]');
if (await reveal.isVisible({ timeout: 4000 }).catch(() => false)) {
  await reveal.click();
  await page.waitForTimeout(500);
}
await nhKelifyRelayFicha(url); // mode ficha NH
```

_B) Solo «Contactar por idealista» en Kelify:_
```js
const portal = await resolveKelifyOutbound(page, 'idealista'); // /out/ o clic enlace
if (portal) {
  const p2 = await context.newPage();
  await p2.goto(portal, { waitUntil: 'domcontentloaded' });
  const verTel = p2.locator('a[href*="ver-telefono"], button:has-text("Ver teléfono")').first();
  if (await verTel.isVisible({ timeout: 6000 }).catch(() => false)) await verTel.click();
  await p2.waitForTimeout(600);
  // extraer tel: href o JSON (mismo criterio que import-particular idealista)
  await p2.close();
}
```
El relay NH prueba `idealista_out` (HTML sin clic); si vacío, hace falta el paso B en VPS.

- Mejor que HTML crudo desde IP bloqueada del VPS

### Sin teléfono en 1er intento
- NO descartar URL
- Upsert NH con telefono vacío si hace falta
- kelify_nuevo: { url, telefono_presente: false, sin_telefono: true }
- Encolar phone_retry (prioridad < recientes)

### Con teléfono
- syncNhParticularFromKelifyLead / import-particular
- panel_dispatch_wa primer_contacto (9–20 Madrid)
- wa_propietario + outbound_whatsapp 643/647

### Métricas (ver lista arriba) en log estructurado + /informe

Archivos: packages/shared/src/nh-panel.ts, api/_kelify-relay.js
```

---

## Verificación panel Daniel

- **Seguimientos → Particulares** (Kelify): altas del día, con y sin teléfono
- **Bots → Estadísticas → WhatsApp**: pipeline importación
- **Bots → Contactos WA**: Primer contacto, José/Javier
- Supabase: `particulares.fuente=kelify` y `telefono` IS NOT NULL para contar “con tel hoy”

---

## Panel NH (agente)

- Relay **ficha** es propiedad NH; no duplicar lógica `/out/` en Captador salvo consumo del API.
- Si el informe VPS solo cuenta envíos WA, exigir el **embudo completo** del bloque métricas.

Ver también: [REGLA-IDEALISTA-NAVEGADOR.md](./REGLA-IDEALISTA-NAVEGADOR.md), `PROMPT-INTEGRACION-CAPTADOR.md`, `docs/CAPTADOR-RESPUESTAS-VPS.md`.