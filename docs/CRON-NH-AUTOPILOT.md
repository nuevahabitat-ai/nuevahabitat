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
3. Escanear **fichas rotas** (zona basura / solo Barcelona / perfil incompleto) → evento `excepcion`
4. **08:00–11:00 UTC** (aprox. mañana CET): `panel_order_sanear_compradores` + `sanear_particulares`
5. Relay Telegram pendiente

Opciones en body: `enrich: false`, `infer: false`, `sanearCompradores: false`, `sanearParticulares: false`, `forceSanear: true` (ignora ventana horaria).

## Ejemplo cron VPS

```bash
# /etc/cron.d/nh-panel-autopilot
# Cada 30 min en horario laboral España (~08–20 CET → 07–19 UTC aprox.)
*/30 8-19 * * 1-6 root CRON_SECRET='…' /opt/captador/scripts/nh-cron-autopilot.sh >> /var/log/nh-autopilot.log 2>&1
```

Script: `scripts/nh-cron-autopilot.sh` (repo NH).