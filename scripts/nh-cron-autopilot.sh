#!/bin/sh
# Llamar desde VPS (CRON_SECRET o NH_PANEL_API_KEY = Vercel).
set -eu
BASE="${NH_PUBLIC_URL:-https://www.nuevahabitat.com}"
SECRET="${CRON_SECRET:-${NH_CRON_SECRET:-${NH_PANEL_API_KEY:-}}}"
if [ -z "$SECRET" ]; then
  echo "nh-cron-autopilot: falta CRON_SECRET o NH_PANEL_API_KEY" >&2
  exit 1
fi
# Default con llaves fuera de ${...:-...} (POSIX / dash en cron VPS).
BODY="${NH_AUTOPILOT_BODY:-}"
if [ -z "$BODY" ]; then
  BODY='{"limit":8,"alarmDays":14}'
fi
curl -sS -m 120 -X POST "$BASE/api/cron-nh-autopilot" \
  -H "Authorization: Bearer $SECRET" \
  -H "Content-Type: application/json" \
  -d "$BODY"
echo