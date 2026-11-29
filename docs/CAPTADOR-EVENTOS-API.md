# API eventos Captador → Nueva Hábitat

Para KPIs **Javier**, WA reales y comandos Telegram. Tabla: `captador_eventos` (migración **076** + cola **077**).

## Cola panel → VPS (migración 077)

Campos nuevos: `prioridad` (0=alarma · 1=primer contacto · 2=seguimiento · 3=compatible/WA), `status` (`pending` | `processing` | `done` | `failed` | `skipped`), `attempts`, `processed_at`.

### Listar pendientes (worker)

```
POST /api/captador-events/pending
Authorization: Bearer $CRON_SECRET
Content-Type: application/json

{ "limit": 50 }
```

### Actualizar estado

```
POST /api/captador-events/status
Authorization: Bearer $CRON_SECRET

{ "event_id": "<uuid>", "status": "done", "attempts": 1 }
```

## Ingesta (VPS)

```
POST https://www.nuevahabitat.com/api/captador-events

(Vercel Hobby: máximo **12** serverless; esta ruta es **rewrite** → `api/notify`, no un `api/captador-events.js` aparte.)
Authorization: Bearer $NH_PANEL_API_KEY
Content-Type: application/json
```

Equivalente interno: `/api/notify?__action=captador-events-ingest`

### Body

```json
{
  "events": [
    {
      "agent": "jose",
      "tipo": "kelify_nuevo",
      "channel": "kelify",
      "entity_type": "particular",
      "entity_id": "uuid-opcional",
      "payload": { "url": "https://kelify.com/...", "compatibles": 4 },
      "idempotency_key": "kelify:abc123"
    },
    {
      "agent": "javier",
      "tipo": "wa_propietario",
      "channel": "whatsapp",
      "payload": { "telefono": "+34…", "slot": ":15" },
      "idempotency_key": "wa:javier:msgid"
    },
    {
      "agent": "alfredo",
      "tipo": "telegram_comando",
      "channel": "telegram",
      "payload": { "intent": "listar_compradores" }
    }
  ]
}
```

Máximo **100** eventos por petición. `idempotency_key` evita duplicados (recomendado).

### Campos

| Campo | Valores |
|-------|---------|
| `agent` | `jose` \| `javier` \| `alfredo` \| `sistema` |
| `tipo` | ver lista abajo |
| `channel` | `kelify`, `telegram`, `whatsapp`, `api`, … |
| `entity_type` | `particular`, `comprador`, … |
| `entity_id` | UUID NH si existe |

### Tipos sugeridos

| tipo | Cuándo emitir |
|------|----------------|
| `kelify_nuevo` | Nuevo particular Kelify (sync José/Javier) |
| `telegram_nuevo` | Nuevo particular vía Telegram (alternativa explícita a kelify+channel telegram) |
| `particular_actualizado` | Update Kelify existente |
| `wa_propietario` | WA enviado a propietario |
| `wa_comprador` | WA a comprador (línea 3005 o Javier2) |
| `nota_comprador` | `appendCompradorNota` |
| `contacto_comprador` | `touchNhCompradorContacto` |
| `comprador_alta` | POST `/api/compradores` OK |
| `seguimiento_particular` | Fila en `particulares_seguimientos` |
| `telegram_comando` | Intent resuelto (listar, alarmas, …) |
| `compatibles_detectados` | Tras `findPanelCompatiblesForSeguimiento` |
| `import_particular` | Tras `POST /api/import-particular` |

## Panel

**Bots → Estadísticas** mezcla Supabase legacy + `captador_eventos` cuando hay datos.

**Bots → Actividad** — últimos eventos vía `admin-captador-events-list`.

## Snippet TypeScript (Captador)

```ts
async function nhLogEvent(ev: {
  agent: 'jose' | 'javier' | 'alfredo' | 'sistema';
  tipo: string;
  channel?: string;
  entity_id?: string;
  payload?: Record<string, unknown>;
  idempotency_key?: string;
}) {
  const key = process.env.NH_PANEL_API_KEY;
  if (!key) return;
  await fetch('https://www.nuevahabitat.com/api/captador-events', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ events: [ev] }),
  }).catch(() => {});
}
```

Llamar desde `syncNhParticularFromKelifyLead`, envío WA, `appendCompradorNota`, `executeAlfredoCommand`, etc.

## Migración

Aplicar `supabase/migrations/076_captador_eventos.sql` en Supabase SQL Editor.