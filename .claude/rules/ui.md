---
paths:
  - "src/components/**"
  - "src/app/**/*.tsx"
  - "src/app/**/*.css"
  - "tailwind.config.ts"
---

# Giao diện

- **Icon chỉ SVG** qua `<Icon name="..." />` từ `src/components/icons/Icon.tsx`. Thiếu icon thì thêm path SVG + tên vào union `IconName` ở đó, không dùng emoji, không thêm thư viện icon mới. Studio Sanity (`/studio`) được dùng emoji.
- **Không "—" (em-dash), không "→" (mũi tên Unicode)** trong mọi chữ người dùng thấy; dùng "-" và "->". Sửa hàng loạt bằng regex xong phải kiểm nút/nhãn không bị rỗng.
- UI text tiếng Việt có dấu; code/identifier tiếng Anh.
- Palette tối (README mục Design System): CSS vars trong `src/app/globals.css`; điểm nhấn `#5fffaa` xanh lá, `#ff5a72` đỏ, `#ffd479` vàng, `#7da9ff` xanh dương, `#a78bff` tím. Thẻ dùng class `glass`, nút `btn btn-primary`, nhãn mục `section-tag`. Không tự đặt màu lạc palette.
- Bề rộng: Tools / Course `max-w-[1400px]`; Blog / Quiz / Pillar `max-w-[1300px]`.
- Font: tiêu đề Plus Jakarta Sans 700-800, thân Be Vietnam Pro 400-500.
- Mobile trước: kiểm 375px, nút chạm ≥ 44px, không tràn ngang, bảng có cuộn ngang.
- Có trạng thái rỗng / lỗi / đang tải; nút gửi khoá khi đang gửi.
- Thứ nặng (chart, editor, canvas) lazy bằng `dynamic(() => import(...), { ssr: false })`.
- Kai không xem preview: trước khi push, chạy agent `ui-auditor` cho mọi thay đổi giao diện.
