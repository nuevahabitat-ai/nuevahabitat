#!/bin/sh
# Llamar desde VPS (misma CRON_SECRET que Vercel).
set -eu
BASE="${NH_PUBLIC_URL:-https://www.nuevahabitat.com}"
SECRET="${CRON_SECRET:-${NH_CRON_SECRET:-}}"
if [ -z "$SECRET" ]; then
  echo "nh-cron-autopilot: falta CRON_SECRET" >&2
  exit 1
fi
curl -sS -m 120 -X POST "$BASE/api/cron-nh-autopilot" \
  -H "Authorization: Bearer $SECRET" \
  -H "Content-Type: application/json" \
  -d "${NH_AUTOPILOT_BODY:-{\"limit\":8,\"alarmDays\":14}}"
echo