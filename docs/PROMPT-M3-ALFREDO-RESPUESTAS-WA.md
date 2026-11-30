# M3 — Alfredo: «no me interesa» → cuestionario y más pisos

**Contexto:** El panel encola WA comerciales (`panel_dispatch_wa`, motivo `nuevo_inmueble` / `rebaja_compatible`). Daniel trabaja en **panel**; Alfredo confirma en **Telegram**. Falta cerrar el bucle cuando el comprador responde por WA.

---

## Comportamiento deseado

Si el comprador contesta que **no le interesa** ese piso (o variantes: *no*, *gracias*, *muy caro*, *otra zona*):

1. **Respuesta corta automática (línea Alfredo, ~3005)**  
   - «Entendido. Tengo más opciones en cartera. ¿Te envío un cuestionario rápido para afinar zona y presupuesto?»  
   - No insistir con el mismo anuncio.

2. **Si acepta o no responde en 24 h con rechazo tajante**  
   - Enviar **enlace cuestionario Alfredo** (misma URL / flujo que ya usáis en WA comprador).

3. **Si el texto trae datos** (zona, €, hab.)  
   - `POST /api/notify?__action=admin-alfredo-parse-comprador` (o herramienta existente en Captador)  
   - Actualizar ficha + nota «importado por Alfredo».

4. **Panel**  
   - `admin-comprador-seguimiento-bot` con resumen de la conversación.  
   - KPI `wa_comprador` / evento en `captador_eventos`.

---

## Dónde implementar (M3 / Captador, no Vercel)

| Pieza | Responsable |
|--------|-------------|
| Detectar intención «rechazo / no interesa» | Worker WA inbound o Geminis en `alfredo-comprador-parse.js` |
| Plantilla respuesta + cuestionario | Captador Alfredo route (mismos topes 15 min) |
| No reenviar el mismo `inmueble_id` ese día | Ya: `comprador_inmueble_wa_avisos` |
| Sugerir **otro** piso | `GET` matching NH: solo **Excelente** distinto inmueble (opcional en v2) |

**El panel ya hace:** filtro Excelente, encolado, dedupe, enlace al detalle. **No hace falta duplicar matching en VPS** salvo ofrecer 2.º piso en la misma conversación.

---

## Prompt sugerido (classifier inbound)

```
El usuario es comprador NH. Último mensaje entrante: «{text}».
Contexto: se le envió aviso del inmueble {ref} ({precio} €).

Si rechaza este piso → reply_kind: "rechazo_piso"
Si pide más info / visita → "interes_visita"
Si da criterios (zona, precio, hab.) → "criterios" + JSON patch
Si spam / fuera tema → "humano"

JSON: { "reply_kind", "reply_text_es", "criterios_patch": { ... } }
```

Plantilla `rechazo_piso` = párrafo corto + oferta cuestionario (arriba).

---

## Panel (ya desplegado)

- **Inmuebles → pestaña «Alfredo WA»**: encolar por ref. sin abrir Telegram.
- **Modal compatibles**: pestañas **Cualificados / Excelente / Inversores / Diagnóstico**.
- Badges 🎯 = solo **cualificados**.

---

## Checklist M3

1. [ ] Inbound WA comprador → cola Alfredo (no José salvo transferencia explícita).  
2. [ ] Clasificador rechazo + respuesta + `seguimiento-bot`.  
3. [ ] Envío cuestionario tras rechazo (flag en ficha `cuestionario_pendiente`).  
4. [ ] Telegram ops: opcional aviso «{nombre} rechazó NH-xxx — cuestionario enviado».