---
paths:
  - "supabase/**"
  - "src/lib/supabase/**"
  - "ops/selfhost/db.sh"
  - "ops/selfhost/db/**"
---

# Postgres tự host / migration

- DB production: Postgres 17 trong cụm Docker `kai-db` trên M1 (`127.0.0.1:55433`, chỉ nghe nội bộ), PostgREST + Storage sau nginx `127.0.0.1:8200`. Từ Internet chỉ mở `GET /storage/v1/object/public/*` qua `sb.nguyenducquang.website`. Không còn Supabase cloud/MCP để kết luận về prod.
- App đọc/ghi bằng service role ở server (`src/lib/supabase/admin.ts`); client trình duyệt (`client.ts`) chỉ dùng anon. Không import `admin.ts` vào component client.
- File mới: `supabase/migrations/NNNN_mo_ta.sql`, NNNN = số lớn nhất + 1. Idempotent (`if not exists`, `or replace`, `on conflict do nothing`, `drop policy if exists` trước `create policy`). File đã áp thì không sửa.
- Bảng mới bật RLS; không có policy = chặn anon, cố ý (ghi comment). Khoá ngoại có index.
- **Code deploy trước, SQL áp sau.** Code đọc bảng/cột mới phải chịu được lúc chưa có (`42P01`, `PGRST205`, `42703` -> trả mặc định, không 500).
- Áp: `ssh Kaiii@100.68.124.11 'bash ~/kai-web/app/current/ops/selfhost/db.sh psql' < supabase/migrations/<file>.sql` (có `ON_ERROR_STOP=1`). Repo không có sổ migration: kiểm đã áp bằng `information_schema` (agent `db-inspector`).
- `DROP`/`DELETE`/`UPDATE` không `WHERE`, xoá dữ liệu thật: hỏi Kai trước.
- Không bao giờ in `db.sh app-env`, `~/kai-web/db/.env`. Backup hằng đêm 02:40 (`db.sh backup`, giữ 14 ngày); trước migration rủi ro thì nhắc Kai chạy `db.sh backup` tay.
- Agent: viết `migration-writer`, đọc số `db-inspector`.
