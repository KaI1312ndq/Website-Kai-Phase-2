# Rà soát UX/UI + nội dung - 12/2026

Phạm vi: toàn site trừ các phần đang có agent khác viết lại (blog, pillar, admin, khoá học, ecom-foundation, case-study, ve-toi, API, layout/page gốc, `src/lib/queries.ts`, `sanity/**`, mảng `links` trong Navbar).

## Đã sửa

### 1. Emoji / ký hiệu làm icon -> SVG
- `Icon.tsx` thêm 15 icon cùng phong cách stroke 24x24: `star` (hỗ trợ `filled`), `check-circle`, `search`, `mail`, `phone`, `map-pin`, `calendar`, `play`, `lock`, `video`, `external-link`, `rotate-ccw`, `arrow-up`, `sparkle`, `dot`. Mọi icon giờ có `aria-hidden` + `focusable="false"` (icon trang trí, không bị screen reader đọc).
- Component mới `src/components/StarRating.tsx` (5 sao SVG + `aria-label` "x trên 5 sao") thay `"★".repeat()` ở trang sản phẩm shop.
- Đã thay ở: sign-in, sign-up, tools/video (topup, chi tiết, tạo video), tools/cv-builder (landing, build, upgrade), tách nền ảnh, tính phí sàn, ROAS, P&L, thuế TNCN, quiz (trang quiz, trang kết quả, QuizResult, QuizRunner, VisualQuestion), shop (rating, back link), lương, trang chủ (dấu ✦ trong marquee).
- Bỏ glyph trong data: `★` ở quiz career, `★` ở P&L, `✓` đầu message CV builder.
- Xoá `src/components/HeroDashboard.tsx` (không được import ở đâu, còn ↑ ● và số "10B" cũ).

### 2. Mũi tên / gạch dài
- `→` -> `->` (trong JSX text dùng `-&gt;`), `↔` -> `<->`, `⇒` -> `=>`, `—` và `–` -> `-` ở tools, quiz data, salary-data, voices, pricing, tax. Nút/link điều hướng (Quay lại, Tiếp tục, Tất cả Tools...) dùng icon `arrow-left`/`arrow-right`.
- Sửa ~60 chỗ "mất mũi tên" do lần xoá `→` trước để lại 2 dấu cách liền nhau (vd "Net Revenue  Gross  EBITDA", "Phân tích data  giải pháp", "Đọc chi tiết " trên thẻ case study). Đã khôi phục thành `->`.
- Tổng: khoảng 54 emoji/glyph icon, 144 mũi tên Unicode, 76 gạch dài/en dash, 14 bullet `•`, 5 sao `★`.

### 3. Trang test
- Xoá `src/app/theme-preview`.

### 4. Trang 404 (`not-found.tsx`)
- Bỏ số liệu cũ ("3 tools", "50+ bài"), mô tả theo tool/quiz thực tế.
- Giữ link `/index`: đã kiểm tra bằng `next start`, `/index` trả 200 và là pillar "Marketing Index" (không phải trang chủ). Đổi thành `/` sẽ làm link "Marketing Index" sai.

### 5. Trang chủ + PersonalCard + Footer
- Badge "Profile 2025" và © footer lấy năm hiện tại.
- Ẩn 3 thẻ case study "Sắp cập nhật"; ẩn cả section Testimonials khi Sanity chưa có nhận xét (trước đây hiện 3 thẻ "Tên · Chức vụ / Công ty").
- Số liệu thống nhất: team hơn 10 người (10+), ngân sách 8-10 tỷ/tháng, 60+ dự án, 5+ năm (trước đó lẫn lộn 12 người / 10 tỷ / 10B+).
- Footer: link Zalo mở tab mới như các link mạng xã hội khác. Không có link chết.
- Metadata: trang /tools ghi "4 tools" -> 5; /quiz ghi "10 quiz" -> 11 (thiếu IQ); /resources ghi "3 tool + 5 quiz" -> "5 tool + 11 quiz".

### 6. Link nội bộ
- Quét toàn bộ `href`/`url` tĩnh trong `src/` đối chiếu route thật (kể cả slug quiz, lương, pillar): không còn link trỏ tới route không tồn tại.

### 7. Accessibility / light theme
- Chữ trắng hard-code trên nền gần trong suốt sẽ gần như vô hình ở light theme -> đổi sang `var(--ink)` (trắng ở dark, navy ở light): preset ROAS, preset/sàn P&L, toggle VND/% P&L, dòng highlight bảng phí sàn, giá tier ở Shop, chi tiết/step ở trang đơn hàng, đáp án đang chọn ở quiz, đáp án đúng ở quiz kiến thức, phân tích MBTI 4 chiều, nút "Thêm vào giỏ".
- `alt` tiếng Việt cho ảnh QR thanh toán, ảnh tách nền, avatar video.
- Rating sao có `aria-label`. Không tìm thấy nút chỉ có icon mà thiếu `aria-label` trong phạm vi được sửa.

## Cần Kai quyết

1. **Sĩ số lớp Ecom Foundation không khớp**: trang chủ ghi "Lớp nhỏ 1-7 người" (khối mentoring), "Lớp nhỏ 1-5 người" (thẻ Early-bird) và FAQ "giới hạn 7 học viên". Chọn 1 con số (chưa sửa vì liên quan dữ liệu khoá học đang được viết lại).
2. **Navbar** mục "P&L gian hàng" có mô tả "Net Revenue  EBITDA" (mất mũi tên, thiếu `->`) nằm trong mảng `links` nên chưa sửa - agent phụ trách Navbar nên đổi thành "Net Revenue -> EBITDA".
3. **Blog content trong `src/lib/blog/*.ts`** (seed draft) còn khoảng 500 ký tự `→`/emoji. Không sửa vì thuộc phần blog đang viết lại và nội dung thật nằm trên Sanity; nếu re-seed nên chạy lại quy tắc no-arrow.
4. **Thẻ "Ngân sách / tháng"** ở khối số liệu giờ hiển thị "8-10 tỷ" (đếm tới 8 rồi hiện "-10 tỷ"). Nếu muốn con số gọn hơn có thể đổi thành "10 tỷ" kèm chú thích "tối đa".
5. **Badge "20+ Mentees"** và "+18% YoY" trên thẻ số liệu chưa có nguồn - kiểm tra lại còn đúng không.
6. **Testimonials**: section hiện bị ẩn cho tới khi có ít nhất 1 nhận xét trong Sanity. Nên xin 3 nhận xét thật để bật lại (là social proof quan trọng).
7. `robots.ts` vẫn disallow `/theme-preview` (vô hại, có thể bỏ khi agent SEO chỉnh robots).
8. CV PDF template (`src/lib/cv/templates.tsx`) vẫn dùng ký tự `•` làm bullet trong file PDF của người dùng - đây là typography của CV, không phải icon UI, nên giữ.
