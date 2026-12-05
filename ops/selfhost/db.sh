#!/usr/bin/env bash
# Quản lý cụm DB website trên M1. Dùng: db.sh init|up|down|status|psql|app-env|backup
#   init     tạo thư mục, chép file khởi tạo Supabase, sinh mật khẩu + JWT (không in ra)
#   up/down  bật/tắt cụm (restart: unless-stopped => OrbStack khởi động lại thì tự lên)
#   psql     mở psql (supabase_admin) trong container; nhận stdin: db.sh psql < file.sql
#   app-env  in các dòng env Supabase cho app (chỉ dùng để ghép vào .env.production, đừng in ra màn hình)
#   backup   pg_dump + nén Storage vào ~/kai-web/backups, giữ 14 bản; có rclone remote `r2` + BACKUP_AGE_RECIPIENT thì đẩy bản mã hoá lên R2
set -euo pipefail
export PATH="/Users/Kaiii/.local/opt/node/bin:/opt/homebrew/bin:$HOME/.orbstack/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

KAI_HOME="${KAI_HOME:-$HOME/kai-web}"
KAI_DB_HOME="$KAI_HOME/db"
ENV_FILE="$KAI_DB_HOME/.env"
COMPOSE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/db" && pwd)"
SUPABASE_INIT_SRC="${SUPABASE_INIT_SRC:-$HOME/omni/supabase/volumes/db}"
PUBLIC_URL="${KAI_SB_PUBLIC_URL:-https://sb.nguyenducquang.website}"

log() { printf '%s kai-db: %s\n' "$(date '+%F %T')" "$*"; }
die() { log "LỖI: $*" >&2; exit 1; }
envval() { grep -E "^$1=" "$ENV_FILE" | head -1 | cut -d= -f2-; }
compose() {
  # env -i: launchd/shell có thể mang env của app; docker compose ưu tiên env hơn --env-file.
  env -i PATH="$PATH" HOME="$HOME" USER="${USER:-Kaiii}" KAI_HOME="$KAI_HOME" KAI_DB_HOME="$KAI_DB_HOME" \
    docker compose --project-directory "$COMPOSE_DIR" -f "$COMPOSE_DIR/docker-compose.yml" --env-file "$ENV_FILE" "$@"
}

make_jwt() {
  JWT_SECRET="$1" ROLE="$2" node -e '
    const c = require("crypto"), b = o => Buffer.from(JSON.stringify(o)).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    const h = b({ alg: "HS256", typ: "JWT" }), p = b({ role: process.env.ROLE, iss: "kai-web", iat: now, exp: now + 315360000 });
    const s = c.createHmac("sha256", process.env.JWT_SECRET).update(h + "." + p).digest("base64url");
    process.stdout.write(h + "." + p + "." + s);'
}

cmd_init() {
  mkdir -p "$KAI_DB_HOME"/{data,storage,init} "$KAI_HOME"/{logs,backups/db,backups/storage}
  for f in realtime webhooks roles jwt _supabase logs pooler; do
    [ -f "$KAI_DB_HOME/init/$f.sql" ] || cp "$SUPABASE_INIT_SRC/$f.sql" "$KAI_DB_HOME/init/$f.sql"
  done
  if [ -f "$ENV_FILE" ]; then log "đã có $ENV_FILE — giữ nguyên"; return 0; fi
  local pw jwt
  pw="$(openssl rand -hex 24)"; jwt="$(openssl rand -hex 32)"
  ( umask 077
    { echo "# DB website — sinh bởi db.sh init $(date +%F). KHÔNG commit, KHÔNG in ra."
      echo "POSTGRES_PASSWORD=$pw"
      echo "JWT_SECRET=$jwt"
      echo "ANON_KEY=$(make_jwt "$jwt" anon)"
      echo "SERVICE_ROLE_KEY=$(make_jwt "$jwt" service_role)"
      echo "PUBLIC_URL=$PUBLIC_URL"
    } > "$ENV_FILE" )
  log "đã tạo $ENV_FILE (không in bí mật)"
}

cmd_up() {
  [ -f "$ENV_FILE" ] || cmd_init
  compose up -d
  local i
  for i in $(seq 1 60); do
    curl -fsS -m 3 -o /dev/null http://127.0.0.1:8200/health 2>/dev/null && { log "cụm DB đã lên"; return 0; }
    sleep 2
  done
  die "cổng 8200 không trả lời sau 120 giây — xem: docker logs kai-db"
}

cmd_status() {
  docker ps --filter "name=^kai-db" --format '{{.Names}}\t{{.Status}}'
  curl -s -m 3 http://127.0.0.1:8200/health || echo "cổng 8200: KHÔNG trả lời"
  docker exec kai-db psql -U supabase_admin -d postgres -qtAc "select 'DB ' || pg_size_pretty(pg_database_size('postgres'))" 2>/dev/null || true
  du -sh "$KAI_DB_HOME/data" "$KAI_DB_HOME/storage" "$KAI_HOME/backups" 2>/dev/null || true
}

cmd_app_env() {
  echo "NEXT_PUBLIC_SUPABASE_URL=$(envval PUBLIC_URL)"
  echo "SUPABASE_URL=$(envval PUBLIC_URL)"
  echo "SUPABASE_INTERNAL_URL=http://127.0.0.1:8200"
  echo "NEXT_PUBLIC_SUPABASE_ANON_KEY=$(envval ANON_KEY)"
  echo "SUPABASE_ANON_KEY=$(envval ANON_KEY)"
  echo "SUPABASE_SERVICE_ROLE_KEY=$(envval SERVICE_ROLE_KEY)"
  echo "DATABASE_URL=postgres://postgres:$(envval POSTGRES_PASSWORD)@127.0.0.1:55433/postgres"
}

cmd_backup() {
  local ts out
  ts="$(date +%Y%m%d-%H%M)"
  out="$KAI_HOME/backups/db/kai-db-$ts.dump"
  docker exec kai-db pg_dump -U supabase_admin -d postgres -Fc -f "/backups/kai-db-$ts.dump"
  [ -s "$out" ] || die "dump rỗng: $out"
  ( umask 077; tar -C "$KAI_DB_HOME" -czf "$KAI_HOME/backups/storage/storage-$ts.tgz" storage )
  chmod 700 "$KAI_HOME/backups" "$KAI_HOME/backups/db" "$KAI_HOME/backups/storage"
  chmod 600 "$out" "$KAI_HOME/backups/storage/storage-$ts.tgz"
  find "$KAI_HOME/backups/db" -name 'kai-db-*.dump' -mtime +14 -delete
  find "$KAI_HOME/backups/storage" -name 'storage-*.tgz' -mtime +14 -delete
  log "backup xong: $(du -h "$out" | cut -f1) DB + $(du -h "$KAI_HOME/backups/storage/storage-$ts.tgz" | cut -f1) Storage"
  # Bản ngoài máy (tuỳ chọn): mã hoá age rồi đẩy R2, không bao giờ đẩy bản chưa mã hoá.
  local rcpt="${BACKUP_AGE_RECIPIENT:-}"
  if [ -n "$rcpt" ] && command -v age >/dev/null && rclone listremotes 2>/dev/null | grep -qx 'r2:'; then
    for f in "$out" "$KAI_HOME/backups/storage/storage-$ts.tgz"; do
      age -r "$rcpt" -o "$f.age" "$f"
      rclone copy "$f.age" "r2:omni-backup/kai-web/$(date +%Y-%m)/" --bwlimit 4M && rm -f "$f.age"
    done
    log "đã đẩy bản mã hoá lên R2 omni-backup/kai-web/"
  else
    log "bỏ qua R2 (thiếu BACKUP_AGE_RECIPIENT / age / remote r2)"
  fi
}

case "${1:-}" in
  init) cmd_init ;;
  up) cmd_up ;;
  down) compose down ;;
  status) cmd_status ;;
  psql) shift; docker exec -i kai-db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 "$@" ;;
  app-env) cmd_app_env ;;
  backup) cmd_backup ;;
  *) echo "Dùng: db.sh init|up|down|status|psql|app-env|backup" >&2; exit 64 ;;
esac
