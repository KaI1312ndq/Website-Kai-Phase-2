#!/usr/bin/env bash
# Deploy một commit lên M1. Dùng: deploy.sh <sha>
# ~/kai-web/app/repo (clone) -> releases/<sha> -> node_modules (clone APFS nếu lock không đổi, không thì npm ci)
# -> build (env thật, NEXT_PUBLIC_* nhúng lúc build) -> đổi symlink current -> restart web -> health 3 lần 200;
# hỏng => lùi về bản trước + exit 1. Giữ 3 bản.
set -euo pipefail
export PATH="/Users/Kaiii/.local/opt/node/bin:/opt/homebrew/bin:$HOME/.orbstack/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
SHA="${1:-}"
[[ "$SHA" =~ ^[0-9a-f]{7,40}$ ]] || { echo "Dùng: deploy.sh <sha>" >&2; exit 64; }

APP="$HOME/kai-web/app"; REPO="$APP/repo"; CUR="$APP/current"
HEALTH_URL="http://127.0.0.1:3100/api/health"
LABEL="gui/$(id -u)/com.kaiweb.web"
KEEP=3
log() { printf '%s deploy: %s\n' "$(date '+%F %T')" "$*"; }

git -C "$REPO" fetch --quiet origin
SHA="$(git -C "$REPO" rev-parse "$SHA")"
REL="$APP/releases/$SHA"
WRAP="$REL/ops/selfhost/run-with-env.sh"
prev=""; [ -L "$CUR" ] && prev="$(readlink "$CUR")"
log "bản hiện tại: ${prev:-<chưa có>} -> $SHA"

[ -d "$REL" ] || git -C "$REPO" worktree add --detach "$REL" "$SHA"
cd "$REL"
PREV_DIR=""; [ -n "$prev" ] && PREV_DIR="$APP/$prev"
if [ -n "$PREV_DIR" ] && [ -d "$PREV_DIR/node_modules" ] && [ ! -e node_modules ] \
   && cmp -s "$PREV_DIR/package-lock.json" package-lock.json && cp -cR "$PREV_DIR/node_modules" node_modules; then
  log "node_modules: clone từ bản trước"
elif [ ! -d node_modules ]; then
  # --ignore-scripts: postinstall của sharp báo lỗi giả trên macOS dù binary darwin-arm64 có sẵn (05/12/2026).
  log "node_modules: npm ci"
  npm ci --no-audit --no-fund --ignore-scripts
  npm rebuild esbuild >/dev/null
fi
if [ -n "$PREV_DIR" ] && [ -d "$PREV_DIR/.next/cache" ] && [ ! -e .next/cache ]; then
  mkdir -p .next && cp -cR "$PREV_DIR/.next/cache" .next/cache && log ".next/cache: clone từ bản trước"
fi
log "build..."
bash "$WRAP" npm run build > "$REL/.deploy-build.log" 2>&1 || { tail -40 "$REL/.deploy-build.log"; log "BUILD ĐỎ — giữ bản cũ"; exit 1; }

ln -sfn "releases/$SHA" "$CUR"
launchctl kickstart -k "$LABEL" 2>/dev/null || launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/com.kaiweb.web.plist"
ok=0
for _ in $(seq 1 45); do
  sleep 2
  if [ "$(curl -s -o /dev/null -m 5 -w '%{http_code}' "$HEALTH_URL")" = 200 ]; then ok=$((ok+1)); [ $ok -ge 3 ] && break; else ok=0; fi
done
if [ $ok -lt 3 ]; then
  log "HEALTH HỎNG — lùi về ${prev:-<không có>}"
  [ -n "$prev" ] && ln -sfn "$prev" "$CUR" && launchctl kickstart -k "$LABEL"
  exit 1
fi
log "OK: đang chạy $SHA"
# giữ KEEP bản gần nhất
ls -t "$APP/releases" | tail -n +$((KEEP+1)) | while read -r old; do
  [ "releases/$old" = "$(readlink "$CUR")" ] && continue
  git -C "$REPO" worktree remove --force "$APP/releases/$old" 2>/dev/null || rm -rf "${APP:?}/releases/$old"
done
git -C "$REPO" worktree prune
