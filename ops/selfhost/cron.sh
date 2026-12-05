#!/usr/bin/env bash
# Gọi một route cron của web trên M1 (thay Vercel Cron). Dùng: cron.sh /api/cron/payos-reconcile
set -euo pipefail
path="${1:?thiếu path}"
[ -n "${CRON_SECRET:-}" ] || { echo "cron: thiếu CRON_SECRET" >&2; exit 78; }
printf 'Authorization: Bearer %s\n' "$CRON_SECRET" > "$HOME/kai-web/.cron-headers" && chmod 600 "$HOME/kai-web/.cron-headers"
code="$(curl -sS -m 300 -o /tmp/kai-cron.out -w '%{http_code}' -H @"$HOME/kai-web/.cron-headers" "http://127.0.0.1:3100$path" || echo 000)"
printf '%s %s %s %s\n' "$(date '+%F %T')" "$path" "$code" "$(head -c 300 /tmp/kai-cron.out 2>/dev/null | tr '\n' ' ')"
[ "$code" = 200 ]
