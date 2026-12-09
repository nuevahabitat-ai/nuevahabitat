# KPIs por bot — qué hay y qué falta

## Ya en panel

**Menú → Bots → Estadísticas** (`admin-bot-metrics` + `captador_eventos` si existe).

**WhatsApp enviados (reales):** bloque en Estadísticas → Resumen (`wa_volume` en `admin-bot-estadisticas`). Cuenta mensajes WA **enviados** (no filas legacy ni cola pendiente), deduplicados como **Bots → Contactos WA**. Periodos: hoy / semana / mes / año natural (Europe/Madrid). Fuente: `captador_eventos` + `comprador_inmueble_wa_avisos` (`lib/server/bots-wa-volume.js`).

Subsecciones: **Actividad** (feed eventos) · **Cableado VPS** (instrucciones ingeniero).

| KPI | Bot | Fuente datos |
|-----|-----|----------------|
| Captaciones nuevas | José | `particulares.fuente` kelify/telegram |
| Importes auto historial | José | `particulares_seguimientos` «Importado automáticamente por José…» |
| Hoy / 7d / 30d | José | Series temporales |
| Altas comprador | Alfredo | `compradores` + notas import |
| Notas con fecha | Alfredo | Parse `[dd/mm/yyyy, hh:mm]` en `notas` |
| Contactos en notas | Alfredo | Líneas con WA/llamada/contacto |
| Consultas gestión | Alfredo | Proxy: «trabajó el pedido», compatible, José |
| Seguimientos particulares | Panel humano | Comentarios sin firma José |
| WA compatibles | Panel | `comprador_inmueble_wa_avisos` |

Granularidad: **día / semana / mes** (selector). Periodo: 30 / 90 / 180 días.

## Lo que NO podemos medir solo con Supabase hoy

| Métrica | Motivo |
|---------|--------|
| **Javier por separado** | No firma en BD; misma captación que José |
| **WA enviados Captador** | Dedupe local VPS; no escribe `comprador_inmueble_wa_avisos` |
| **Comandos Telegram** («/listar», «cuántos compradores») | No hay log en NH |
| **touchNhCompradorContacto** | No deja fila audit; solo PATCH columnas |
| **Mensajes WA José vs Alfredo línea 3005** | Sin evento en Postgres |

## Roadmap (con ingeniero Captador)

1. **`captador_eventos`** (opcional): `agent`, `tipo`, `payload`, `created_at` desde worker  
2. **Captador → insert** en `comprador_inmueble_wa_avisos` al enviar WA  
3. **Unificar matching** `listing-match.ts` ↔ panel  
4. **Javier**: campo `captador_agent` en `particulares` o tag en comentario acordado  

## API

```
POST /api/notify?__action=admin-bot-metrics
Authorization: Bearer <JWT admin>
{ "days": 90, "granularity": "day" | "week" | "month" }
```