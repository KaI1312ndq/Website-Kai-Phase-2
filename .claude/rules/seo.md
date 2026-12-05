---
paths:
  - "src/app/layout.tsx"
  - "src/app/page.tsx"
  - "src/app/sitemap.ts"
  - "src/app/robots.ts"
  - "src/app/opengraph-image.tsx"
  - "src/app/**/opengraph-image.tsx"
  - "src/app/**/page.tsx"
  - "src/lib/site-identity.ts"
  - "src/lib/blog/**"
  - "src/middleware.ts"
  - "docs/identity/**"
---

# SEO trang công khai

- **Canonical theo từng trang**, URL tuyệt đối `https://www.nguyenducquang.website/...` (www là canonical; apex 301 sang www ở `next.config.js`). KHÔNG đặt `canonical` ở layout gốc.
- **Một thực thể tác giả**: Person `@id` `https://www.nguyenducquang.website/#person` ở `src/lib/site-identity.ts`; bài viết, công cụ, khoá học trỏ `author`/`creator` về `@id` đó. Không dựng Person mới ở trang con. Kế hoạch danh tính: `docs/identity/README.md`.
- **Crawler không dính Clerk**: Clerk đang là instance dev (307 handshake). `src/middleware.ts` cho bot bỏ qua Clerk ở trang công khai; route mới cần `auth()` server phải thêm vào `needsAuth`, trang công khai thì không.
- **Giữ tĩnh/ISR**: blog `revalidate = 60`, sitemap 1 giờ. Không thêm `cookies()`/`headers()`/`force-dynamic` vào trang công khai.
- Trang mới đáng index -> thêm vào `src/app/sitemap.ts`. Admin/account/checkout/seed/studio không vào sitemap, `noindex`.
- Metadata tiếng Việt có dấu, không "—"/"→", không emoji. Title ~60 ký tự, description ~120-160 ký tự, một H1/trang.
- OG ảnh động (Satori): không `inline-flex`, không `filter: blur`; kiểm route `/api/blog-cover`, `/api/quiz-cover` sau khi sửa.
- Sau deploy có trang mới quan trọng: nhắc Kai (hoặc dùng `/api/notify-google?secret=...` nếu Kai bảo) yêu cầu lập chỉ mục.
- Soát diff: agent `seo-reviewer`; audit toàn site/dữ liệu GSC: plugin `claude-seo`.
