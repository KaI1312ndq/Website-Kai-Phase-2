---
paths:
  - "src/app/api/**"
  - "src/middleware.ts"
  - "src/lib/admin.ts"
  - "src/lib/payment/**"
  - "src/lib/video/**"
  - "src/lib/supabase/**"
---

# API, quyền, thanh toán

- Route ghi / admin: `auth()` (Clerk) + `isAdmin()` (`src/lib/admin.ts`) ở SERVER trước khi đọc/ghi. Dữ liệu của người dùng lọc theo `userId` của phiên, không tin `userId` từ body/query. Ẩn UI không phải bảo mật.
- Route cần `auth()` phải nằm trong `needsAuth` của `src/middleware.ts`.
- Cron (`src/app/api/cron/*`, gọi bởi launchd `com.kaiweb.cron-payos`): chỉ tin `Authorization: Bearer ${CRON_SECRET}`. `x-vercel-cron` chỉ được tin khi `VERCEL=1` (tự host thì ai cũng giả được).
- Seed (`/api/seed-*`): chỉ tin `SEED_SECRET`. Không in giá trị secret vào log/response/commit/chat.
- Webhook: Resend/Clerk kiểm chữ ký Svix; PayOS kiểm checksum; xử lý idempotent (đến 2 lần không cộng 2 lần).
- Số tiền / giá / token lấy từ server/DB, không từ client.
- Form công khai (comments, quiz-leads, newsletter, contact, course-apply) giữ rate limit theo IP.
- Không fetch URL do người dùng nhập từ server (SSRF tới cổng nội bộ M1 `8200`, `55433`, `3100`).
- Response lỗi không lộ stack trace, email/điện thoại người khác. `NEXT_PUBLIC_*` không chứa khoá bí mật.
- Route chạy lâu: Cloudflare Tunnel cắt request quá 100 giây (lỗi 524). Việc dài (render video) để `worker/` làm, route chỉ xếp việc và trả ngay.
- Soát diff: agent `security-reviewer`.
