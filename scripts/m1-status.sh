#!/usr/bin/env bash
# Xem nhanh trạng thái website trên M1. Dùng: npm run m1:status
M1="${KAI_M1:-Kaiii@100.68.124.11}"
echo "== Internet"; for u in https://www.nguyenducquang.website/api/health https://nguyenducquang.website/; do
  printf '%s %s\n' "$(curl -s -o /dev/null -m 10 -w '%{http_code}' "$u")" "$u"; done
ssh "$M1" 'echo "== Bản đang chạy: $(readlink ~/kai-web/app/current)"; launchctl list | grep kaiweb;
  echo "== DB"; bash ~/kai-web/app/current/ops/selfhost/db.sh status;
  echo "== Cron gần nhất"; tail -2 ~/kai-web/logs/cron.log 2>/dev/null; echo "== Backup gần nhất"; tail -2 ~/kai-web/logs/backup.log 2>/dev/null;
  echo "== Ổ đĩa"; df -h / | tail -1'
