# Website tự host trên M1 (từ 05/12/2026)

`www.nguyenducquang.website` chạy trên MacBook M1 (cùng máy với Media Omni, `ssh Kaiii@100.68.124.11` qua Tailscale), không còn Vercel. Lý do: team Vercel bị hạ gói, mọi deployment trả 402 `DEPLOYMENT_DISABLED` từ 04/12/2026.

Mọi thứ của website nằm ở `~/kai-web/` trên M1, tách khỏi `~/omni/` của Media Omni (tunnel riêng, cụm DB riêng, khoá riêng).

## Sơ đồ

```
Internet ── Cloudflare (zone nguyenducquang.website, Tunnel `kai-web`) ── cloudflared (com.kaiweb.cloudflared)
   www.nguyenducquang.website ─► 127.0.0.1:3100  Next `next start` (com.kaiweb.web)
   nguyenducquang.website     ─► 127.0.0.1:3100  (next.config.js 301 sang www)
   sb.nguyenducquang.website  ─► 127.0.0.1:8201  nginx: CHỈ GET /storage/v1/object/public/* (ảnh public), còn lại 404

Trong M1:
   Next ─► SUPABASE_INTERNAL_URL http://127.0.0.1:8200 (nginx) ─► PostgREST / Storage ─► Postgres 17 (127.0.0.1:55433)
   Cụm Docker `kai-db` (OrbStack): kai-db, kai-db-rest, kai-db-storage, kai-db-gw — trần RAM tổng ~1,3 GB
```

Nội dung blog/khoá học nằm trong Postgres (không còn Sanity). Dịch vụ ngoài: Clerk (đăng nhập), Resend (email), PayOS, fal.ai/Anthropic/FPT (AI video).

## Thư mục trên M1

| Đường dẫn | Nội dung |
|---|---|
| `~/kai-web/app/repo` | clone repo (deploy key chỉ đọc, host ssh `github-kaiweb`) |
| `~/kai-web/app/releases/<sha>` | các bản build (giữ 3) |
| `~/kai-web/app/current` | symlink bản đang chạy |
| `~/kai-web/app/shared/.env.production` | env thật của app (chmod 600, cú pháp bash) |
| `~/kai-web/db/{data,storage,.env}` | dữ liệu Postgres, file Storage, khoá DB |
| `~/kai-web/backups/{db,storage}` | backup hằng đêm (giữ 14 ngày) |
| `~/kai-web/logs/` | `web`, `cloudflared`, `cron`, `backup` (.log / .err.log) |
| `~/.cloudflared/kai-web.yml` | cấu hình tunnel (mẫu: `cloudflared/kai-web.yml.example`) |

## launchd

| Label | Việc |
|---|---|
| `com.kaiweb.web` | Next :3100, KeepAlive |
| `com.kaiweb.cloudflared` | Tunnel `kai-web`, KeepAlive |
| `com.kaiweb.cron-payos` | gọi `/api/cron/payos-reconcile` 5 phút/lần (Bearer `CRON_SECRET`) |
| `com.kaiweb.backup` | 02:40 hằng ngày: `db.sh backup` |

Cụm DB chạy bằng Docker `restart: unless-stopped`, không qua launchd.

```bash
U=gui/$(id -u)
launchctl list | grep kaiweb
launchctl kickstart -k $U/com.kaiweb.web          # khởi động lại web
tail -f ~/kai-web/logs/web.err.log
bash ~/kai-web/app/current/ops/selfhost/db.sh status
```

## Việc hằng ngày (từ máy dev, trong repo)

| Việc | Lệnh |
|---|---|
| Trạng thái | `npm run m1:status` |
| Deploy (sau khi push `main`) | `npm run deploy:m1` |
| Deploy một commit cụ thể | `npm run deploy:m1 -- <sha>` |
| psql vào DB | `ssh Kaiii@100.68.124.11 'bash ~/kai-web/app/current/ops/selfhost/db.sh psql'` |

`deploy.sh`: worktree `releases/<sha>` → node_modules (clone APFS nếu `package-lock.json` không đổi, không thì `npm ci --ignore-scripts`) → build với env thật → đổi `current` → restart web → cần 3 lần `/api/health` 200 trong 90 giây, hỏng thì tự lùi bản trước.

Lùi tay: `ls -t ~/kai-web/app/releases`, rồi `ln -sfn releases/<sha-cũ> ~/kai-web/app/current && launchctl kickstart -k gui/$(id -u)/com.kaiweb.web`.

Vercel không build nữa (`vercel.json` `ignoreCommand`; đặt env `VERCEL_BUILD_ON_DEPLOY=1` trên Vercel nếu muốn bật lại).

## Env

- Sửa env: `ssh Kaiii@100.68.124.11` rồi sửa `~/kai-web/app/shared/.env.production`, hoặc từ máy dev: `echo 'KEY=giá trị' | ssh Kaiii@100.68.124.11 'bash ~/kai-web/app/current/ops/selfhost/setenv.sh'` (tự backup `.env.production.bak.<ts>`). Khoá server: `launchctl kickstart -k gui/$(id -u)/com.kaiweb.web`; khoá `NEXT_PUBLIC_*`: phải `npm run deploy:m1`.
- Đừng để nano/editor mở file env lâu rồi lưu: nó ghi đè bằng nội dung cũ (đã từng xoá mất khoá Clerk).
- Lấy lại khoá Sensitive từ Vercel (khi team Vercel hết bị chặn): `npm run envgrab`. Build preview tạm mã hoá env bằng khoá RSA của M1 (`~/kai-web/tmp/envgrab.key`), giải mã trên M1, chỉ điền khoá đang trống. Xong thì `npx vercel rm <preview> --yes` và `npm run deploy:m1`.

## Migration DB

File SQL mới đặt ở `supabase/migrations/`, áp tay sau khi deploy:

```bash
ssh Kaiii@100.68.124.11 'bash ~/kai-web/app/current/ops/selfhost/db.sh psql' < supabase/migrations/<file>.sql
```

## Backup và khôi phục

- `db.sh backup`: `pg_dump -Fc` + nén Storage vào `~/kai-web/backups`, giữ 14 ngày. Nếu env có `BACKUP_AGE_RECIPIENT` và M1 có `age` + rclone remote `r2` thì đẩy thêm bản **mã hoá** lên R2 `omni-backup/kai-web/` (dùng chung khoá age của Media Omni).
- Khôi phục: `docker exec -i kai-db pg_restore -U supabase_admin -d postgres --clean --if-exists < ~/kai-web/backups/db/<file>.dump`, Storage: giải nén `storage-*.tgz` vào `~/kai-web/db/`.

## Dựng lại từ đầu

1. `git clone github-kaiweb:KaI1312ndq/Website-Kai-Phase-2.git ~/kai-web/app/repo`
2. `bash ~/kai-web/app/repo/ops/selfhost/db.sh init && bash ~/kai-web/app/repo/ops/selfhost/db.sh up` (chép file khởi tạo từ `~/omni/supabase/volumes/db`, sinh khoá)
3. Áp schema + dữ liệu (lần đầu lấy từ Supabase cloud bằng `supabase db dump`; sau này từ backup).
4. Dựng `~/kai-web/app/shared/.env.production`: các khoá dịch vụ ngoài + `db.sh app-env` + `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET`. `chmod 600`.
5. Chép `launchd/*.plist` vào `~/Library/LaunchAgents/`, `launchctl bootstrap gui/$(id -u) <plist>` từng cái; deploy bản đầu bằng `deploy.sh <sha>`.
6. Tunnel: `cloudflared tunnel create kai-web`, chép `cloudflared/kai-web.yml.example` thành `~/.cloudflared/kai-web.yml`; DNS trên Cloudflare: `www`, `@`, `sb` là CNAME `<tunnel-id>.cfargotunnel.com` (Proxied).

## Bẫy đã gặp

- `npm ci` lỗi ở postinstall của `sharp` ("Please add node-addon-api") dù binary darwin-arm64 có sẵn ⇒ `--ignore-scripts` + `npm rebuild esbuild`; sharp vẫn chạy.
- Khoá "Sensitive" trên Vercel là chỉ ghi: `vercel env pull` trả rỗng (Clerk, Resend, Sanity write token, PayOS...) ⇒ phải lấy lại từ dashboard từng dịch vụ.
- Header `x-vercel-cron` ai cũng giả được khi không ở Vercel ⇒ route cron chỉ tin header này khi `VERCEL=1`; tự host bắt buộc Bearer `CRON_SECRET`.
- `next start -H 127.0.0.1` + `clerkMiddleware()` => vòng proxy vô hạn (`Failed to proxy http://localhost:3100` ECONNREFUSED/EADDRNOTAVAIL): Clerk rewrite về `req.url` (host `localhost`), Next coi khác origin nên tự proxy. Phải chạy `-H localhost` + `NODE_OPTIONS=--dns-result-order=ipv4first` (vẫn chỉ nghe 127.0.0.1).
- `docker compose` ưu tiên biến môi trường hơn `--env-file` ⇒ `db.sh` chạy compose với `env -i`.
