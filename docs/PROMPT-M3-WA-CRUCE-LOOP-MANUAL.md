# M3 — Cruzado de líneas WA + bucle bot (urgente operativa Daniel)

**Fecha:** 2026-11-30  
**Contexto:** Daniel no puede usar WhatsApp Web en paz: el Captador responde solo y repite el mismo texto muchas veces en el mismo chat.

## Síntoma (captura Daniel)

- Varios mensajes seguidos (p. ej. **9 en 3 minutos**):  
  *«Disculpe, no he interpretado bien su consulta. ¿Desea revisar compradores, alarmas de seguimiento o el plan del día?»*
- Líneas implicadas en operativa: **643 877 644** y **647 219 602** (José / Javier / Alfredo según slot :00 / :15 y cola `panel_dispatch_wa`).
- **Cruce:** la misma sesión o número que usa el bot para envío automático coincide con la que Daniel usa para escribir **a mano** a leads → mensajes del bot pisan la conversación humana.

## Comportamiento exigido

1. **Antibucle**
   - Máximo **1** respuesta fallback por chat y **ventana 24 h** (idempotency_key `wa:fallback:{chatId}:{day}`).
   - Si el último mensaje saliente del bot ya es esa plantilla → **no reenviar**.
   - Rate limit: no más de **1** auto-respuesta cada **15 min** por contacto (misma regla Alfredo comercial).

2. **Modo humano / cruce**
   - Variable entorno o flag Redis: `WA_MANUAL_PAUSE=1` o «pause 2 h» por línea → **cero** auto-envío en ese número.
   - Opcional: si detectáis actividad humana en Web (último mensaje enviado manual sin prefijo bot), pausar auto **30 min** en ese chat (`chatId` en denylist temporal).
   - **Nunca** encolar `panel_dispatch_wa` al teléfono del propio operador / chats internos NH.

3. **Clasificador**
   - Esa plantilla es para **comandos ops / Telegram**, no para **propietarios ni compradores** en línea Javier/José.
   - Inbound WA de particulares/compradores → flujo captación o Alfredo, **no** menú «compradores / alarmas / plan del día» salvo chat explícito de ops.

4. **Panel NH (Daniel)**
   - Ver envíos en **Bots → Contactos** cuando el VPS mande `payload.text` / `body` en `wa_*` y `seguimiento_particular`.
   - Encaje con `docs/PROMPT-M3-VPS-ACCION.md` y `PROMPT-M3-ALFREDO-RESPUESTAS-WA.md`.

## Checklist M3

- [ ] Identificar qué proceso envía la plantilla «no he interpretado bien…» (worker, Alfredo, Javier2).
- [ ] Dejar de dispararla en chats de **clientes** y en **bucle**.
- [ ] Separar o pausable: línea **manual Daniel** vs **auto bot**.
- [ ] Confirmar mapa: **643…** = ?, **647…** = ? (José / Javier / Alfredo).
- [ ] Tras fix, confirmar por Telegram con un chat de prueba sin duplicados.