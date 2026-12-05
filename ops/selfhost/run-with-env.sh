#!/usr/bin/env bash
# launchd không đọc .env: nạp env rồi exec lệnh. Dùng: run-with-env.sh <lệnh> [đối số…]
set -euo pipefail
export PATH="/Users/Kaiii/.local/opt/node/bin:/opt/homebrew/bin:$HOME/.orbstack/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
ENV_FILE="${KAI_ENV_FILE:-$HOME/kai-web/app/shared/.env.production}"
[ -r "$ENV_FILE" ] || { echo "run-with-env: không đọc được $ENV_FILE" >&2; exit 78; }
set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a
exec "$@"
