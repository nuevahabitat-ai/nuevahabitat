# Respuestas verificadas Captador VPS (Nov 2026)

Fuente: auditoría contra `/opt/captador`, producción NH y `D:\Proyectos\Captador`.  
**Lee esto antes de** `PROMPT-INTEGRACION-CAPTADOR.md` si hay contradicciones.

## Correcciones vs documentación antigua

| Tema | Antes (NH doc) | Realidad |
|------|----------------|----------|
| Horario José | 9–20h, 30 min, 1 piso/slot | Extracción **6–23**, cron **cada 12 min**, **4 pisos/slot**, José **:00**, Javier **:15**, envío WA **9–20** |
| Badge Javier | `Registrado por Javier` | **No existe**. Historial firmado **José (Kelify)** o **José (Telegram · chat)** |
| `appendCompradorNota` | Sella contacto +14d | Solo **append a `notas`**. Contacto: **`touchNhCompradorContacto` (7d, 2d buzón)** |
| `POST /api/particulares` | Roadmap | **No implementado** (GET-only) |
| Compatibles | Mismo motor panel | **Dos motores** (`listing-match.ts` vs `comprador-matching.js`) |
| Limit API | 50 | Captador pide **80** → NH debe clamar **80** |

## Javier

- Bot Telegram (`javier-bot.ts`), mismo worker, `captadorAgent: "javier"`, slot **:15**.
- **No firma** `particulares_seguimientos` como Javier.
- WA: línea secondary (`whatsapp-javier2-service:3006`).

## Textos seguimiento (badges José)

- `Importado automáticamente por José (Kelify)` + `→ juan|daniel`
- `Importado automáticamente por José (Telegram · {chat})`

## Alfredo en notas

Detectar `/Alfredo/i`, p. ej. `Alfredo trabajó el pedido: …`, no solo `Importado por Alfredo`.

## Flujo Kelify

1. `POST /api/import-particular` (sin auth)
2. Insert Supabase service role + fila `particulares_seguimientos`

## fuente `telegram`

Hoy falla CHECK → cae a `manual`. Migración NH **075** añade `telegram` al enum.

## Automatización NH acordada

- **`admin-sync-captador-pipeline`** (manual + cron externo `CRON_SECRET`)
- **No** webhook VPS por ahora
- Resincronizar `lib/server/captador-shared/` desde Captador antes de confiar en parsers NH

## Huecos conocidos (Captador o NH)

- `buildCompradorRow` debe aceptar **`tipo_inmueble`** (API).
- Captador **no** escribe `comprador_inmueble_wa_avisos` (solo panel).
- `GET /api/particulares` debe exponer **`fuente`**, **`url`** (hecho en NH).

Ver preguntas originales: `docs/CAPTADOR-PREGUNTAS-INGENIERO.md`.