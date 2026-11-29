# Cron NH Autopilot (VPS, no Vercel Hobby)

El panel **no debe** depender de crons frecuentes en Vercel Hobby (límite 2 jobs / 1× día).
El worker NH ya corre cada minuto en Contabo → añade ahí la llamada HTTP.

## Endpoint

```http
POST https://www.nuevahabitat.com/api/cron-nh-autopilot
Authorization: Bearer <CRON_SECRET>
Content-Type: application/json

{
  "limit": 8,
  "alarmDays": 14,
  "forceSanear": false
}
```

## Qué hace (cada tick que lo llames)

1. Enriquecer fichas comprador desde notas (lote)
2. Inferir criterios (lote)
3. Escanear **fichas rotas** → **reparar lote** (limpia zona basura + inferir, hasta 15)
4. Evento `excepcion` si siguen quedando rotas
5. **Saneos:** mañana lotes grandes; **horario laboral** micro-lotes (3) cada tick
6. **Rebajas de cartera** — hasta 5 inmuebles con `precio_anterior` − `precio` ≥ 500 € sin `panel_dispatch_wa` para ese precio → Alfredo encolado (`rebaja_dispatch:{id}:{precio}`)
6. **Pisos nuevos** — hasta 4 inmuebles `disponible` sin `nuevo_dispatch:{id}` → compatibles Excelente
7. **Captado automático** — empareja `propietario_telefono` del inmueble con particular → `estado=captado` + eventos `particular_captado` / `particular_estado`
8. Relay Telegram pendiente

Opciones en body: `enrich: false`, `infer: false`, `rebajaAuto: false`, `rebajaMax: 5`, `nuevoInmuebleAuto: false`, `nuevoMax: 4`, `particularCaptadoSync: false`, `sanearCompradores: false`, `sanearParticulares: false`, `forceSanear: true` (ignora ventana horaria).

Solo rebajas: `POST /api/cron-rebaja-wa-auto` (misma auth).

## Ejemplo cron VPS

```bash
# /etc/cron.d/nh-panel-autopilot
# Cada 30 min en horario laboral España (~08–20 CET → 07–19 UTC aprox.)
*/30 8-19 * * 1-6 root CRON_SECRET='…' /opt/captador/scripts/nh-cron-autopilot.sh >> /var/log/nh-autopilot.log 2>&1
```

Script: `scripts/nh-cron-autopilot.sh` (repo NH).