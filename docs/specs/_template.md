# Spec: <tên việc, một dòng>

> **Trạng thái:** Đề xuất - chờ duyệt · **Cập nhật:** DD/MM/YYYY · **Nguồn sự thật:** tài liệu này (sau khi build: <file code / bảng DB>) · **Liên quan:** <link tương đối: brief, spec khác, `ops/selfhost/README.md`...>

<!-- Khi build xong mà thực tế khác thiết kế: thêm bảng "Thực hiện so với spec" ngay đây, không sửa phần thiết kế gốc.

### Thực hiện so với spec (DD/MM/YYYY)

|Mục|Trạng thái|Khác với spec|
|---|---|---|
|D1 ...|Xong / Chưa / Không làm|...|
-->

## 0. Tóm tắt

- **Vấn đề:** <1-2 câu, ai bị ảnh hưởng, đo được thế nào>
- **Đề xuất:** <1-2 câu>
- **Kết quả mong đợi:** <con số / hành vi kiểm được: traffic, tỉ lệ đăng ký, thời gian tải...>

### Quyết định cần Kai chốt

|#|Câu hỏi|A (khuyên)|B|C|
|---|---|---|---|---|
|D1|...|... - vì ...|...|...|

### Quyết định đã chốt (DD/MM/YYYY)

- D1: <A/B/C> - <lý do Kai nêu>

### Không làm trong spec này

- ...

## 1. Bối cảnh và hiện trạng

Đọc từ code / DB ngày DD/MM/YYYY. Tách: **đo được** (path:line, SQL, lệnh) / **suy ra** / **đoán**.

## 2. Thiết kế

|Mảnh|File (mới / sửa)|
|---|---|
|Trang / route|`src/app/...`|
|Logic thuần (test được)|`src/lib/...`|
|DB|`supabase/migrations/NNNN_....sql` (mới)|
|Nội dung (Sanity / seed)|...|

### Luồng chính

1. ...

### Dữ liệu

- Bảng/cột mới, RLS, index. Code chịu được lúc SQL chưa áp thế nào.

### Quyền và bảo mật

- Ai được gọi route nào (`auth()` + `isAdmin()`?), secret nào, webhook kiểm chữ ký gì, rate limit.

### SEO / hiệu năng

- Trang tĩnh/ISR hay động; canonical, schema, sitemap; ảnh OG. Tác động lên RAM M1 (cron, polling, job dài -> `worker/`).

## 3. Rủi ro

|Rủi ro|Khả năng|Cách giảm|
|---|---|---|
|...|thấp/vừa/cao|...|

## 4. Lộ trình

|Bước|Việc|Agent|Xong khi|
|---|---|---|---|
|1|Migration|`migration-writer`|file SQL + code degrade an toàn|
|2|Code|`coder`|`npx tsc --noEmit` sạch|
|3|Soát|`code-reviewer` + `security-reviewer` / `seo-reviewer` / `ui-auditor`|không còn CHẶN|
|4|Ship|phiên chính|`git push origin <branch>:main` + `npm run deploy:m1` + áp SQL|

## 5. Nghiệm thu

- [ ] `npm run m1:status`: đúng sha, health 200
- [ ] <hành vi 1 kiểm bằng curl / trình duyệt, desktop + 375px>
- [ ] <SEO: Googlebot 200, canonical đúng> (nếu trang công khai)
- [ ] <DB: bảng/cột có thật trên M1> (nếu có migration)
- [ ] Không "—"/"→"/emoji trong chữ mới

## 6. Kai cần làm

- ...

## 7. Câu hỏi còn mở

- ...
