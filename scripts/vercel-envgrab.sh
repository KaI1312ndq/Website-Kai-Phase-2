#!/usr/bin/env bash
# Lấy lại env "Sensitive" từ Vercel (không pull được) bằng một build PREVIEW tạm, không đụng production.
# Build chỉ chạy ops/selfhost/envgrab/grab.js: mã hoá env bằng khoá công khai của M1 rồi in ra log.
# Máy dev chỉ thấy bản mã; giải mã + ghi vào ~/kai-web/app/shared/.env.production diễn ra trên M1,
# và CHỈ điền các khoá đang trống (không ghi đè khoá đã có).
# Dùng: npm run envgrab   (cần: đăng nhập vercel CLI, team Vercel không bị chặn)
set -euo pipefail
M1="${KAI_M1:-Kaiii@100.68.124.11}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
mkdir -p "$W/.vercel" "$W/out"
cp "$ROOT/ops/selfhost/envgrab/grab.js" "$ROOT/ops/selfhost/envgrab/keys.txt" "$W/"
PROJ="$ROOT/.vercel/project.json"; [ -f "$PROJ" ] || PROJ="$(git -C "$ROOT" worktree list --porcelain | awk '/^worktree /{print $2; exit}')/.vercel/project.json"
cp "$PROJ" "$W/.vercel/project.json"
echo ok > "$W/out/index.html"
echo '{"framework":null,"installCommand":"true","buildCommand":"node grab.js","outputDirectory":"out"}' > "$W/vercel.json"
# Khoá RSA: sinh trên M1 nếu chưa có, chỉ lấy phần công khai về
ssh "$M1" 'umask 077; mkdir -p ~/kai-web/tmp; [ -f ~/kai-web/tmp/envgrab.key ] || openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out ~/kai-web/tmp/envgrab.key 2>/dev/null; openssl pkey -in ~/kai-web/tmp/envgrab.key -pubout' > "$W/pub.pem"
echo "Deploy preview tạm..."
URL="$(cd "$W" && npx -y vercel@latest deploy --yes 2>/dev/null | tail -1)"
echo "Preview: $URL"
(cd "$W" && npx -y vercel@latest inspect "$URL" --logs --wait 2>&1) | grep -E 'ENVGRAB' > "$W/log.txt" || true
grep -h 'ENVGRAB_KEYS' "$W/log.txt" | head -1
scp -q "$ROOT/ops/selfhost/envgrab/decrypt.js" "$M1:kai-web/tmp/envgrab-decrypt.js"
ssh "$M1" 'export PATH=$HOME/.local/opt/node/bin:$PATH; F=~/kai-web/app/shared/.env.production; node ~/kai-web/tmp/envgrab-decrypt.js --only-empty $F | bash ~/kai-web/app/current/ops/selfhost/setenv.sh' < "$W/log.txt"
echo "Xong. Xoá preview tạm: npx vercel rm $URL --yes ; rồi npm run deploy:m1 (khoá NEXT_PUBLIC_* cần build lại)."
