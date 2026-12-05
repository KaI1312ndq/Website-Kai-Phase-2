# CLAUDE.md - luật làm việc cho AI trên repo website Kai

Website cá nhân **www.nguyenducquang.website** của Nguyễn Đức Quảng (Kai): blog, công cụ tính (phí sàn, ROAS, P&L, thuế TNCN, CV builder, video AI), quiz, shop sản phẩm số, khoá học, trang `/ve-toi`, admin `/admin`. Tổng quan dài (routes, nội dung, design system): `README.md`.

Trả lời Kai bằng **tiếng Việt**, nêu rõ cái gì đã kiểm, cái gì chưa.

## Kiến trúc (một trang)

| Lớp | Ở đâu |
|---|---|
| App | Next.js 15.5 App Router, React 19, Tailwind. Code ở `src/` (`src/app`, `src/components`, `src/lib`), middleware `src/middleware.ts` |
| Blog / nội dung | Postgres (bảng `posts`, `case_studies`, `products`... migration `0009`), soạn ở `/account/admin/*` bằng `RichEditor` TipTap (`src/components/editor`), truy vấn ở `src/lib/queries.ts`. Ảnh ở bucket `media`. Sanity đã gỡ từ 12/2026 |
| DB | Postgres 17 tự host (Supabase stack rút gọn: PostgREST + Storage) trên M1, client ở `src/lib/supabase/{admin,client,server}.ts`. Migration ở `supabase/migrations/NNNN_*.sql` |
| Đăng nhập | Clerk (instance dev; crawler bỏ qua Clerk ở trang công khai, xem comment đầu `src/middleware.ts`) |
| Email · thanh toán · AI | Resend · PayOS/VietQR · fal.ai/Anthropic/FPT (video), worker render ở `worker/` |
| Hosting | MacBook M1 tự host từ 05/12/2026 (Cloudflare Tunnel `kai-web`, launchd `com.kaiweb.*`). Vercel KHÔNG build nữa. Vận hành: `ops/selfhost/README.md` |

## Lệnh

| Việc | Lệnh |
|---|---|
| Dev local | `npm run dev` (cổng 3000) |
| Kiểm kiểu | `npx tsc --noEmit` |
| Build thử | `npm run build` (chỉ khi đụng cấu hình Next, trang công khai, OG, sitemap) |
| Trạng thái prod | `npm run m1:status` |
| Deploy | `git push origin <branch>:main` rồi `npm run deploy:m1` (mặc định `origin/main`; một commit cụ thể: `npm run deploy:m1 -- <sha>`) |
| Áp migration | `ssh Kaiii@100.68.124.11 'bash ~/kai-web/app/current/ops/selfhost/db.sh psql' < supabase/migrations/<file>.sql` (sau khi code đã deploy) |
| SQL đọc | giao agent `db-inspector` (chỉ đọc, qua `db.sh psql`) |
| Sửa env prod | `echo 'KEY=giá trị' \| ssh Kaiii@100.68.124.11 'bash ~/kai-web/app/current/ops/selfhost/setenv.sh'`; khoá `NEXT_PUBLIC_*` phải deploy lại |

Repo chưa có bộ test tự động và `next lint` chưa cấu hình: cổng kiểm là `npx tsc --noEmit` (+ `npm run build` khi cần) + kiểm thủ công theo bảng ở `docs/specs/README.md`.

## Quy tắc vàng

1. **Ship thẳng main, một lần push**: `git push origin <branch>:main` (không merge nhánh, không mở PR trừ khi Kai bảo) rồi `npm run deploy:m1`. Push mà không deploy thì prod KHÔNG đổi. Sau deploy kiểm `npm run m1:status` (health 200, đúng sha); chưa thấy thì nói "chưa chứng minh". Kai không xem preview => phải tự soát UX/UI kỹ trước khi push.
2. **Không bao giờ in secret**: không `cat`/`echo` `.env*`, `~/kai-web/app/shared/.env.production`, `~/kai-web/db/.env`, `.mcp.json`, output `db.sh app-env`. Hỏi "đã có khoá X chưa" thì kiểm bằng `grep -c '^X=' <file>`, không in giá trị. `.env*` không commit.
3. **Chữ trên site**: KHÔNG dùng "—" (em-dash) và "→" (mũi tên Unicode); dùng "-" và "->". Áp cho mọi chữ người dùng thấy: UI, blog, quiz, metadata, OG, email.
4. **Icon chỉ SVG** qua `<Icon name="..." />` (`src/components/icons/Icon.tsx`; thiếu icon thì thêm vào đó). KHÔNG emoji trong UI người dùng.
5. **Migration idempotent** (`if not exists`, `on conflict do nothing`), file mới = số lớn nhất + 1 ở `supabase/migrations/`. Code deploy trước, SQL áp sau => code phải chịu được lúc bảng/cột chưa có. File đã áp thì không sửa. `DROP`/`DELETE`/`UPDATE` không `WHERE` phải hỏi Kai. Chi tiết: `.claude/rules/db-migrations.md`.
6. **Quyền kiểm ở server**: route ghi dữ liệu / admin phải `auth()` của Clerk + kiểm admin (`src/lib/admin.ts`) ở server; ẩn UI không phải bảo mật. Route cron chỉ tin Bearer `CRON_SECRET` (header `x-vercel-cron` ai cũng giả được khi tự host).
7. **Trang công khai giữ tĩnh/ISR**: không thêm `cookies()`/`headers()`/`force-dynamic` vào trang công khai vô cớ (M1 là máy nhà, RAM chung với Media Omni). SEO: `.claude/rules/seo.md`.
8. **UI tiếng Việt, code/identifier tiếng Anh.** Commit `type(scope): mô tả tiếng Việt`, kết bằng dòng `Co-Authored-By` của model đang chạy.

## Đọc gì, khi nào

| Khi việc là... | Đọc |
|---|---|
| Vận hành M1, deploy, env, backup, bẫy tự host | `ops/selfhost/README.md` (mục "Bẫy đã gặp") |
| Viết spec / plan cho việc lớn | `docs/specs/README.md` + `docs/specs/_template.md` |
| Phân vai agent, quy trình làm việc với subagent | `docs/AGENTS.md` |
| SEO danh tính, schema Person | `docs/identity/README.md`, `src/lib/site-identity.ts` |
| Routes, nội dung, design system | `README.md` (grep đúng mục, đừng đọc cả file) |
| Luật theo vùng code | `.claude/rules/*.md` - tự nạp khi Read/Edit file khớp `paths:` |

Kỷ luật ngữ cảnh: file dài thì grep rồi Read đúng đoạn; dò nhiều file / log dài / kết quả SQL lớn thì giao subagent, chỉ nhận kết luận. Kết luận về hiện trạng thì đọc từ `origin/main` và code, không từ tài liệu cũ (README phần Deployment/Hosting còn nhắc Vercel là lịch sử).

## Phân vai agent

Danh mục đầy đủ, khi nào gọi, luồng làm việc, Learn Loop: `docs/AGENTS.md`. Tóm tắt:

| Nhóm | Agent |
|---|---|
| Tra cứu (đọc) | `Explore` (có sẵn) · `db-inspector` |
| Xây (ghi) | `coder` · `debugger` · `migration-writer` |
| Soát trước push (đọc) | `code-reviewer` · `security-reviewer` · `seo-reviewer` · `ui-auditor` |
| Chạy lệnh & kiểm (đọc) | `test-runner` · `release-verifier` |
| Tài liệu | `doc-writer` |

- Brief cho subagent (nó không thấy hội thoại): mục tiêu · file được đụng · ràng buộc · tiêu chí "xong" · thứ đã loại trừ.
- Dòng đầu báo cáo của mọi agent: `KẾT QUẢ: <trạng thái> - <1 câu>`. Agent ghi không tự `git commit`/`push`.
- Báo cáo của subagent là giả thuyết: đọc lại đúng `path:line` trước khi sửa theo.
- Không gọi agent cho việc 2-3 lệnh đã biết đích.

## Bài học đã thành luật

| Bài học | Nguồn |
|---|---|
| `next start -H 127.0.0.1` + `clerkMiddleware()` gây vòng proxy vô hạn => chạy `-H localhost` + `NODE_OPTIONS=--dns-result-order=ipv4first` | `ops/selfhost/README.md` |
| Clerk instance dev 307 mọi request chưa có cookie => Googlebot không thấy nội dung. Trang công khai cho crawler bỏ qua Clerk | `src/middleware.ts` |
| `canonical: "/"` ở layout gốc làm mọi trang thành bản sao trang chủ => canonical khai theo từng trang | `docs/identity/README.md` |
| Sửa env bằng editor mở lâu rồi lưu từng xoá mất khoá Clerk => dùng `setenv.sh` | `ops/selfhost/README.md` |

Thêm luật mới: hỏi trước "máy kiểm được không?"; được thì viết script/test, không thì thêm 1 dòng vào bảng trên hoặc đúng file ở `.claude/rules/`.
