# Roadmap bots — panel NH (prioridades)

## Ya en panel (Nov 2026)

| Pieza | Dónde |
|-------|--------|
| Métricas legacy + VPS | Bots → Métricas |
| Feed actividad | Bots → Actividad VPS |
| Monitor salud (freshness, alertas) | Bots → Cableado VPS |
| Última acción VPS por ficha | Modal comprador / particular (`entity_id`) |
| Ingesta | `POST /api/captador-events` → `notify` |

## Top 3 siguiente (valor / esfuerzo)

1. **Badge agente fiable** — ampliar uso de `captador_eventos` en listas (batch `entity_id`) y dejar regex como fallback.
2. **Pregúntale al bot** — botón en ficha → `admin-agent-chat` con `entity_id` + contexto (sin VPS).
3. **Reconciliación** — informe semanal: particular sin `kelify_nuevo`, WA sin seguimiento, compatibles sin `wa_comprador`.

## Requiere VPS (panel → bots)

- Dispatcher comandos (WA ahora, priorizar piso) con secreto distinto a `NH_PANEL_API_KEY`.
- Respetar topes WA del VPS (cooldown, 6/h, 12–15/día).

## Ops

- PII en `payload` — solo admins; enmascarar teléfonos en UI.
- Retención 90 días en `captador_eventos` (cron SQL o Edge).