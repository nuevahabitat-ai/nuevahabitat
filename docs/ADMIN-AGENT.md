# Asistente IA panel (Gemini)

- **UI:** pestaña **✦ IA** arriba a la derecha (como leads); al pulsar, modal compacto para chatear.
- **API:** `POST /api/notify?__action=admin-agent-chat` (JWT admin).
- **Env:** `GEMINI_API_KEY` en Vercel **o** en Supabase (`private_integrations.gemini_api_key`):
  ```bash
  node scripts/setup-gemini-integration.mjs
  ```
  Modelos (fallback): `gemini-2.5-flash` → `gemini-2.0-flash` → … (Google AI Studio). Diagnóstico: `POST /api/notify?__action=admin-agent-health` (JWT admin).

Body:

```json
{
  "message": "Busca Ramon Ros y infiere criterios",
  "context": { "section": "compradores", "compradorId": "uuid-opcional" },
  "history": [{ "role": "user", "content": "..." }, { "role": "assistant", "content": "..." }]
}
```

Herramientas (datos reales + panel):

- **Métricas:** `obtener_resumen_panel` (evita inventar “15 compradores”).
- **Compradores:** buscar, listar, ver, actualizar, anotar, inferir criterios, enriquecer desde notas.
- **Inmuebles / particulares:** buscar inmuebles, listar/anotar particulares.
- **UI:** ir a sección, abrir ficha, compatibles, refrescar vista.

Roadmap: más acciones (visitas, leads email, wizard inmueble) vía herramientas nuevas sin exponer service role al navegador.

No sustituye a Alfredo/José en VPS; mismo Supabase con reglas de no borrar.
