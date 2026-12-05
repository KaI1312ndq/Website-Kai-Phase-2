---
paths:
  - "ops/**"
  - "scripts/deploy-m1.sh"
  - "scripts/m1-status.sh"
  - "scripts/vercel-envgrab.sh"
  - "next.config.js"
  - "vercel.json"
---

# Vận hành M1

- Nguồn sự thật: `ops/selfhost/README.md` (sơ đồ, launchd, env, backup, "Bẫy đã gặp"). Đọc mục bẫy trước khi đổi cách chạy Next, tunnel, compose.
- M1 dùng chung với Media Omni (`~/omni/`): website ở `~/kai-web/`, tunnel/DB/khoá riêng. Không đụng gì dưới `~/omni/` và các launchd `com.mediaomni.*`.
- Deploy: push `main` (một lần `git push origin <branch>:main`) rồi `npm run deploy:m1`. `deploy.sh` tự lùi nếu health không đạt 3 lần 200 trong 90 giây. Kiểm sau: `npm run m1:status` / agent `release-verifier`.
- Env: chỉ sửa bằng `setenv.sh` (có backup); không mở editor lâu trên `.env.production`. Không bao giờ `cat`/in file env, `db.sh app-env`, khoá trong `ops/selfhost/envgrab/`.
- Next phải chạy `-H localhost` + `NODE_OPTIONS=--dns-result-order=ipv4first` (tránh vòng proxy của `clerkMiddleware`).
- `docker compose` của `db.sh` chạy với `env -i` (compose ưu tiên env shell hơn `--env-file`) - giữ nguyên.
- `npm ci` trên M1 dùng `--ignore-scripts` + `npm rebuild esbuild` (postinstall `sharp` báo lỗi giả).
- Vercel không build (`vercel.json` `ignoreCommand`); không bật lại trừ khi Kai bảo.
- Thao tác restart dịch vụ, đổi DNS/tunnel, khôi phục backup trên M1: hỏi Kai trước.
