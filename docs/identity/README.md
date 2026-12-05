# Danh tính trên Google: "Nguyễn Đức Quảng", "Đức Quảng", "Quảng UpBase"

Mục tiêu: tìm các tên này trên Google ra website, LinkedIn và (về sau) Knowledge Panel.

## Đã làm trên website (05/12/2026)

- Person schema chung có `@id` `https://www.nguyenducquang.website/#person`, `alternateName` gồm Đức Quảng, Quảng UpBase, Nguyen Duc Quang, Kai; mọi bài viết, công cụ, khoá học trỏ `author/creator` về cùng `@id` này (`src/lib/site-identity.ts`).
- Trang tiểu sử kiểu wiki: `/ve-toi` (ProfilePage + FAQPage + Breadcrumb). Title: "Nguyễn Đức Quảng (Quảng UpBase) là ai?".
- H1 trang chủ có tên đầy đủ; title site "Nguyễn Đức Quảng (Quảng UpBase)".
- Bỏ `canonical: "/"` ở layout gốc (trước đây mọi trang không tự khai báo đều báo Google là bản sao của trang chủ).

## Thứ tự nên làm (hiệu quả giảm dần)

1. **Search Console**: gửi sitemap, xác thực bản sửa lỗi noindex, yêu cầu lập chỉ mục `/`, `/ve-toi` (Claude làm được trong khung trình duyệt).
2. **Đồng bộ tên trên các hồ sơ** (xem `profiles-checklist.md`): Google nối thực thể nhờ cùng tên + cùng link về website.
3. **Wikidata** (`wikidata-item.md`): dễ được chấp nhận hơn Wikipedia, Google đọc trực tiếp cho Knowledge Graph. Cần ít nhất 1-2 nguồn độc lập (bài báo, trang giải thưởng) để không bị xoá.
4. **Wikipedia tiếng Việt** (`wikipedia-vi-draft.md`): chỉ nên gửi khi có 2-3 bài báo độc lập viết về Quảng (không phải thông cáo, không phải bài tự viết). Thiếu nguồn thì bài gần như chắc chắn bị xoá vì "không đủ độ nổi bật" và "tự quảng bá", và việc bị xoá còn để lại lịch sử bất lợi.
5. **Knowledge Panel**: khi Google hiện khung thông tin cho tên, bấm "Xác nhận nhận diện khung này" để chỉnh sửa.

## Vì sao Claude không tự đăng Wikipedia/Wikidata

Cần tạo tài khoản và đăng nội dung công khai dưới danh nghĩa Kai; quy định Wikipedia còn bắt buộc người có xung đột lợi ích phải tự khai báo. Claude soạn sẵn mọi thứ, Kai tạo tài khoản và bấm đăng; Claude có thể mở trang và hướng dẫn từng bước trong khung trình duyệt.
