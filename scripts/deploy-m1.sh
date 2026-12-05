#!/usr/bin/env bash
# Deploy website lên M1 từ máy dev. Dùng: npm run deploy:m1 [sha]  (mặc định origin/main — nhớ push trước)
set -euo pipefail
M1="${KAI_M1:-Kaiii@100.68.124.11}"
git fetch -q origin
SHA="$(git rev-parse "${1:-origin/main}")"
echo "Deploy $SHA lên $M1 ..."
ssh "$M1" "cd ~/kai-web/app/repo && git fetch -q origin && git checkout -q --detach $SHA && bash ops/selfhost/deploy.sh $SHA"
