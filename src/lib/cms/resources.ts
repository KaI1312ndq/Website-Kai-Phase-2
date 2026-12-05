/**
 * Cấu hình khai báo cho các loại nội dung trong admin (/account/admin/*).
 * Dùng chung cho API (lọc + ép kiểu dữ liệu ghi DB) và giao diện (bảng + form).
 * File này không import gì phía server để dùng được ở client.
 */

export type FieldType =
  | "text"
  | "textarea"
  | "slug"
  | "number"
  | "boolean"
  | "select"
  | "tags"
  | "image"
  | "images"
  | "datetime"
  | "richtext"
  | "url"
  | "privateFile"
  | "fileUrl"
  | "ref";

export type Option = { value: string; label: string };

export type Field = {
  /** Tên cột DB. Dạng "cot.khoa" = khoá con trong cột jsonb. */
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  help?: string;
  placeholder?: string;
  options?: Option[];
  /** slug: sinh tự động từ field này */
  from?: string;
  /** image/images/fileUrl/privateFile: thư mục con khi upload */
  folder?: string;
  /** image: cho phép tạo ảnh bằng AI (chỉ ảnh bìa bài viết) */
  ai?: boolean;
  /** privateFile: cột lưu tên file hiển thị */
  nameKey?: string;
  /** ref: resource được tham chiếu */
  ref?: ResourceKey;
  /** Vị trí trong form: cột chính hay cột phụ bên phải */
  side?: boolean;
  min?: number;
  max?: number;
  maxLength?: number;
  rows?: number;
};

export type ListColumn = {
  key: string;
  label: string;
  type?: "text" | "image" | "boolean" | "date" | "number" | "money" | "status" | "tags" | "select";
  options?: Option[];
  width?: string;
};

export type ResourceKey =
  | "posts"
  | "case-studies"
  | "products"
  | "product-testimonials"
  | "vouchers"
  | "testimonials"
  | "brands"
  | "timeline"
  | "settings";

export type ResourceConfig = {
  key: ResourceKey;
  table: string;
  label: string;
  singular: string;
  description?: string;
  titleField: string;
  /** Cột select cho danh sách (không lấy nội dung dài) */
  listSelect: string;
  listColumns: ListColumn[];
  orderBy: { column: string; ascending: boolean; nullsFirst?: boolean }[];
  searchFields: string[];
  filters?: { key: string; label: string; options: Option[] }[];
  fields: Field[];
  /** Cột nội dung TipTap */
  richtext?: { json: string; html: string; text?: string; readTime?: string };
  singleton?: boolean;
  /** Đường dẫn công khai để xem trên site */
  publicPath?: (row: Record<string, unknown>) => string | null;
  defaults?: Record<string, unknown>;
  /** Cột slug (để revalidate trang chi tiết) */
  slugField?: string;
};

export const POST_CATEGORIES: Option[] = [
  { value: "tmdt-co-ban", label: "TMĐT 101" },
  { value: "ads-scaling", label: "Ads & Scaling" },
  { value: "unit-economics", label: "Unit Economics" },
  { value: "mua-vu-sale", label: "Mùa vụ & Sale" },
  { value: "team-leadership", label: "Team & Leadership" },
  { value: "case-study-data", label: "Case Study & Data" },
  { value: "tam-ly-mindset", label: "Tâm lý & Mindset" },
  { value: "thue-cong-cu", label: "Thuế & Công cụ" },
  { value: "ecom", label: "Ecommerce (cũ)" },
  { value: "performance", label: "Performance Marketing (cũ)" },
  { value: "leadership", label: "Leadership (cũ)" },
  { value: "tiktok", label: "TikTok Shop (cũ)" },
  { value: "shopee", label: "Shopee (cũ)" },
  { value: "mindset", label: "Mindset (cũ)" },
  { value: "psychology", label: "Tâm lý (cũ)" },
  { value: "career", label: "Hướng nghiệp (cũ)" },
];

export const POST_STATUS: Option[] = [
  { value: "draft", label: "Nháp" },
  { value: "scheduled", label: "Hẹn giờ" },
  { value: "published", label: "Đã đăng" },
];

const CASE_CATEGORIES: Option[] = [
  { value: "performance", label: "Performance" },
  { value: "team", label: "Team" },
  { value: "strategy", label: "Strategy" },
];

const PRODUCT_CATEGORIES: Option[] = [
  { value: "excel", label: "Excel" },
  { value: "pdf", label: "PDF" },
  { value: "templates", label: "Templates" },
  { value: "bundle", label: "Bundle" },
];

const YES_NO = (yes: string, no: string): Option[] => [
  { value: "true", label: yes },
  { value: "false", label: no },
];

export const RESOURCES: Record<ResourceKey, ResourceConfig> = {
  posts: {
    key: "posts",
    table: "posts",
    label: "Bài viết",
    singular: "bài viết",
    description: "Blog: soạn thảo, SEO, ảnh bìa, hẹn giờ đăng.",
    titleField: "title",
    slugField: "slug",
    listSelect: "id, title, slug, category, status, featured, featured_order, published_at, updated_at, cover_url, view_count, like_count, read_time",
    listColumns: [
      { key: "cover_url", label: "", type: "image", width: "64px" },
      { key: "title", label: "Tiêu đề" },
      { key: "category", label: "Chuyên mục", type: "select", options: POST_CATEGORIES },
      { key: "status", label: "Trạng thái", type: "status", options: POST_STATUS },
      { key: "featured", label: "Nổi bật", type: "boolean" },
      { key: "view_count", label: "Lượt xem", type: "number" },
      { key: "published_at", label: "Ngày đăng", type: "date" },
    ],
    orderBy: [
      { column: "published_at", ascending: false, nullsFirst: true },
      { column: "created_at", ascending: false },
    ],
    searchFields: ["title", "slug", "excerpt"],
    filters: [
      { key: "status", label: "Trạng thái", options: POST_STATUS },
      { key: "category", label: "Chuyên mục", options: POST_CATEGORIES },
      { key: "featured", label: "Nổi bật", options: YES_NO("Nổi bật", "Thường") },
    ],
    richtext: { json: "content_json", html: "content_html", text: "content_text", readTime: "read_time" },
    defaults: { status: "draft", featured: false, tags: [] },
    publicPath: (r) => (r.slug ? `/blog/${r.slug}` : null),
    fields: [
      { key: "title", label: "Tiêu đề", type: "text", required: true, maxLength: 200 },
      { key: "slug", label: "Slug (URL)", type: "slug", from: "title", required: true },
      { key: "excerpt", label: "Mô tả ngắn", type: "textarea", rows: 3, maxLength: 400, help: "Hiện ở thẻ bài viết và làm mô tả SEO nếu để trống bên dưới." },
      { key: "content_json", label: "Nội dung", type: "richtext" },
      { key: "seo_title", label: "SEO title", type: "text", maxLength: 70, help: "Để trống = dùng tiêu đề. Nên dưới 60 ký tự." },
      { key: "seo_description", label: "SEO description", type: "textarea", rows: 2, maxLength: 200, help: "Nên 120-160 ký tự." },
      { key: "status", label: "Trạng thái", type: "select", options: POST_STATUS, side: true, required: true },
      { key: "published_at", label: "Ngày đăng / hẹn giờ", type: "datetime", side: true, help: "Hẹn giờ: bài tự hiện khi tới giờ này." },
      { key: "category", label: "Chuyên mục", type: "select", options: POST_CATEGORIES, side: true },
      { key: "tags", label: "Tags", type: "tags", side: true },
      { key: "cover_url", label: "Ảnh bìa", type: "image", folder: "covers", ai: true, side: true },
      { key: "cover_alt", label: "Alt ảnh bìa", type: "text", side: true },
      { key: "featured", label: "Bài nổi bật", type: "boolean", side: true },
      { key: "featured_order", label: "Thứ tự nổi bật", type: "number", side: true, min: 0 },
    ],
  },

  "case-studies": {
    key: "case-studies",
    table: "case_studies",
    label: "Case study",
    singular: "case study",
    titleField: "title",
    slugField: "slug",
    listSelect: "id, title, slug, brand, category, featured, published, sort_order, cover_url, updated_at",
    listColumns: [
      { key: "cover_url", label: "", type: "image", width: "64px" },
      { key: "title", label: "Tiêu đề" },
      { key: "brand", label: "Thương hiệu" },
      { key: "category", label: "Nhóm", type: "select", options: CASE_CATEGORIES },
      { key: "published", label: "Hiển thị", type: "boolean" },
      { key: "featured", label: "Nổi bật", type: "boolean" },
      { key: "sort_order", label: "Thứ tự", type: "number" },
    ],
    orderBy: [{ column: "sort_order", ascending: true }, { column: "created_at", ascending: false }],
    searchFields: ["title", "brand", "slug"],
    richtext: { json: "content_json", html: "content_html", text: "content_text" },
    defaults: { published: true, featured: false, sort_order: 0, platforms: [], tags: [] },
    publicPath: (r) => (r.slug ? `/case-study/${r.slug}` : null),
    fields: [
      { key: "title", label: "Tiêu đề", type: "text", required: true },
      { key: "slug", label: "Slug (URL)", type: "slug", from: "title", required: true },
      { key: "brand", label: "Thương hiệu", type: "text" },
      { key: "role", label: "Vai trò", type: "text" },
      { key: "headline", label: "Con số nổi bật", type: "text", placeholder: "VD: +320%" },
      { key: "headline_label", label: "Nhãn con số", type: "text", placeholder: "VD: Doanh thu" },
      { key: "description", label: "Mô tả ngắn", type: "textarea", rows: 3 },
      { key: "content_json", label: "Nội dung chi tiết", type: "richtext" },
      { key: "published", label: "Hiển thị trên site", type: "boolean", side: true },
      { key: "featured", label: "Nổi bật", type: "boolean", side: true },
      { key: "sort_order", label: "Thứ tự", type: "number", side: true },
      { key: "category", label: "Nhóm", type: "select", options: CASE_CATEGORIES, side: true },
      { key: "cover_url", label: "Ảnh bìa", type: "image", folder: "case-studies", side: true },
      { key: "platforms", label: "Nền tảng", type: "tags", side: true },
      { key: "tags", label: "Tags", type: "tags", side: true },
      { key: "award", label: "Giải thưởng", type: "text", side: true },
    ],
  },

  products: {
    key: "products",
    table: "products",
    label: "Sản phẩm",
    singular: "sản phẩm",
    description: "Sản phẩm số bán trong /shop. File bán lưu riêng tư, khách tải bằng link có hạn.",
    titleField: "title",
    slugField: "slug",
    listSelect: "id, title, slug, price, category, active, sort_order, cover_url, master_file_name, updated_at",
    listColumns: [
      { key: "cover_url", label: "", type: "image", width: "64px" },
      { key: "title", label: "Tên" },
      { key: "price", label: "Giá", type: "money" },
      { key: "category", label: "Loại", type: "select", options: PRODUCT_CATEGORIES },
      { key: "active", label: "Đang bán", type: "boolean" },
      { key: "master_file_name", label: "File bán" },
      { key: "sort_order", label: "Thứ tự", type: "number" },
    ],
    orderBy: [{ column: "sort_order", ascending: true }, { column: "created_at", ascending: false }],
    searchFields: ["title", "slug", "short_description"],
    filters: [{ key: "active", label: "Trạng thái", options: YES_NO("Đang bán", "Ngừng bán") }],
    richtext: { json: "content_json", html: "content_html" },
    defaults: { active: true, price: 0, sort_order: 0, bullets: [], mockup_urls: [] },
    publicPath: (r) => (r.slug ? `/shop/${r.slug}` : null),
    fields: [
      { key: "title", label: "Tên sản phẩm", type: "text", required: true },
      { key: "slug", label: "Slug (URL)", type: "slug", from: "title", required: true },
      { key: "short_description", label: "Mô tả ngắn", type: "textarea", rows: 3 },
      { key: "bullets", label: "Điểm nổi bật", type: "tags", help: "Mỗi dòng/Enter là 1 ý." },
      { key: "content_json", label: "Mô tả chi tiết", type: "richtext" },
      { key: "price", label: "Giá (VND)", type: "number", required: true, min: 0, side: true },
      { key: "active", label: "Đang bán", type: "boolean", side: true },
      { key: "category", label: "Loại", type: "select", options: PRODUCT_CATEGORIES, side: true },
      { key: "sort_order", label: "Thứ tự", type: "number", side: true },
      { key: "cover_url", label: "Ảnh bìa", type: "image", folder: "products", side: true },
      { key: "mockup_urls", label: "Ảnh mockup", type: "images", folder: "products", side: true },
      { key: "master_file_path", label: "File bán (riêng tư)", type: "privateFile", nameKey: "master_file_name", folder: "products", side: true, help: "Chỉ khách đã thanh toán tải được, qua link 5 phút." },
      { key: "preview_file_url", label: "File xem thử (công khai)", type: "fileUrl", folder: "previews", side: true },
    ],
  },

  "product-testimonials": {
    key: "product-testimonials",
    table: "product_testimonials",
    label: "Đánh giá sản phẩm",
    singular: "đánh giá",
    titleField: "reviewer_name",
    listSelect: "id, reviewer_name, reviewer_role, rating, verified, featured, product_id, review_date",
    listColumns: [
      { key: "reviewer_name", label: "Người đánh giá" },
      { key: "reviewer_role", label: "Vai trò" },
      { key: "rating", label: "Sao", type: "number" },
      { key: "verified", label: "Đã mua", type: "boolean" },
      { key: "featured", label: "Nổi bật", type: "boolean" },
      { key: "review_date", label: "Ngày", type: "date" },
    ],
    orderBy: [{ column: "review_date", ascending: false }],
    searchFields: ["reviewer_name", "content"],
    defaults: { rating: 5, verified: false, featured: false },
    fields: [
      { key: "product_id", label: "Sản phẩm", type: "ref", ref: "products", required: true },
      { key: "reviewer_name", label: "Tên", type: "text", required: true },
      { key: "reviewer_role", label: "Vai trò / nghề", type: "text" },
      { key: "content", label: "Nội dung", type: "textarea", rows: 5, required: true },
      { key: "rating", label: "Số sao (1-5)", type: "number", min: 1, max: 5, side: true },
      { key: "verified", label: "Đã mua hàng", type: "boolean", side: true },
      { key: "featured", label: "Nổi bật", type: "boolean", side: true },
      { key: "review_date", label: "Ngày đánh giá", type: "datetime", side: true },
      { key: "reviewer_avatar", label: "Ảnh đại diện", type: "image", folder: "avatars", side: true },
    ],
  },

  vouchers: {
    key: "vouchers",
    table: "vouchers",
    label: "Voucher",
    singular: "voucher",
    description: "Mã giảm giá cho /shop. Mã luôn lưu chữ in hoa.",
    titleField: "code",
    listSelect: "id, code, display_name, type, value, visibility, active, expires_at, max_uses, used_count",
    listColumns: [
      { key: "code", label: "Mã" },
      { key: "display_name", label: "Tên hiển thị" },
      { key: "type", label: "Loại", type: "select", options: [{ value: "percent", label: "%" }, { value: "fixed", label: "Số tiền" }] },
      { key: "value", label: "Giá trị", type: "number" },
      { key: "visibility", label: "Hiển thị", type: "select", options: [{ value: "public", label: "Công khai" }, { value: "hidden", label: "Ẩn" }] },
      { key: "active", label: "Bật", type: "boolean" },
      { key: "used_count", label: "Đã dùng", type: "number" },
      { key: "expires_at", label: "Hết hạn", type: "date" },
    ],
    orderBy: [{ column: "created_at", ascending: false }],
    searchFields: ["code", "display_name"],
    filters: [{ key: "active", label: "Trạng thái", options: YES_NO("Đang bật", "Đã tắt") }],
    defaults: { type: "percent", visibility: "hidden", active: true, value: 10 },
    fields: [
      { key: "code", label: "Mã", type: "text", required: true, maxLength: 40, placeholder: "VD: KAI10" },
      { key: "display_name", label: "Tên hiển thị", type: "text" },
      { key: "description", label: "Mô tả", type: "textarea", rows: 2 },
      { key: "internal_note", label: "Ghi chú nội bộ", type: "textarea", rows: 2 },
      { key: "type", label: "Loại giảm", type: "select", required: true, options: [{ value: "percent", label: "Phần trăm (%)" }, { value: "fixed", label: "Số tiền cố định (VND)" }], side: true },
      { key: "value", label: "Giá trị", type: "number", required: true, min: 0, side: true },
      { key: "min_order_value", label: "Đơn tối thiểu (VND)", type: "number", min: 0, side: true },
      { key: "max_uses", label: "Số lượt tối đa", type: "number", min: 0, side: true, help: "Để trống = không giới hạn." },
      { key: "expires_at", label: "Hết hạn", type: "datetime", side: true },
      { key: "visibility", label: "Hiển thị", type: "select", options: [{ value: "public", label: "Công khai trong shop" }, { value: "hidden", label: "Ẩn (chỉ ai có mã)" }], side: true },
      { key: "active", label: "Đang bật", type: "boolean", side: true },
    ],
  },

  testimonials: {
    key: "testimonials",
    table: "testimonials",
    label: "Testimonials",
    singular: "testimonial",
    description: "Cảm nhận hiển thị ở trang chủ.",
    titleField: "name",
    listSelect: "id, name, role, company, rating, published, sort_order, avatar_url",
    listColumns: [
      { key: "avatar_url", label: "", type: "image", width: "48px" },
      { key: "name", label: "Tên" },
      { key: "role", label: "Vai trò" },
      { key: "company", label: "Công ty" },
      { key: "rating", label: "Sao", type: "number" },
      { key: "published", label: "Hiển thị", type: "boolean" },
      { key: "sort_order", label: "Thứ tự", type: "number" },
    ],
    orderBy: [{ column: "sort_order", ascending: true }, { column: "created_at", ascending: false }],
    searchFields: ["name", "company", "content"],
    defaults: { rating: 5, published: true, sort_order: 0 },
    fields: [
      { key: "name", label: "Tên", type: "text", required: true },
      { key: "role", label: "Vai trò", type: "text" },
      { key: "company", label: "Công ty", type: "text" },
      { key: "content", label: "Nội dung", type: "textarea", rows: 6, required: true },
      { key: "avatar_url", label: "Ảnh đại diện", type: "image", folder: "avatars", side: true },
      { key: "rating", label: "Số sao (1-5)", type: "number", min: 1, max: 5, side: true },
      { key: "published", label: "Hiển thị", type: "boolean", side: true },
      { key: "sort_order", label: "Thứ tự", type: "number", side: true },
    ],
  },

  brands: {
    key: "brands",
    table: "brands",
    label: "Thương hiệu",
    singular: "thương hiệu",
    description: "Logo chạy ở trang chủ. Không có logo thì dùng logo mặc định theo tên.",
    titleField: "name",
    listSelect: "id, name, logo_url, url, featured, sort_order",
    listColumns: [
      { key: "logo_url", label: "", type: "image", width: "64px" },
      { key: "name", label: "Tên" },
      { key: "url", label: "Website" },
      { key: "featured", label: "Hiển thị", type: "boolean" },
      { key: "sort_order", label: "Thứ tự", type: "number" },
    ],
    orderBy: [{ column: "sort_order", ascending: true }, { column: "name", ascending: true }],
    searchFields: ["name"],
    filters: [{ key: "featured", label: "Hiển thị", options: YES_NO("Đang hiện", "Đang ẩn") }],
    defaults: { featured: true, sort_order: 0 },
    fields: [
      { key: "name", label: "Tên", type: "text", required: true },
      { key: "url", label: "Website", type: "url" },
      { key: "logo_url", label: "Logo", type: "image", folder: "brands", side: true },
      { key: "featured", label: "Hiển thị trên trang chủ", type: "boolean", side: true },
      { key: "sort_order", label: "Thứ tự", type: "number", side: true },
    ],
  },

  timeline: {
    key: "timeline",
    table: "timeline_items",
    label: "Timeline",
    singular: "mốc",
    description: "Hành trình sự nghiệp ở trang chủ.",
    titleField: "title",
    listSelect: "id, year, title, current, sort_order",
    listColumns: [
      { key: "year", label: "Năm", width: "120px" },
      { key: "title", label: "Tiêu đề" },
      { key: "current", label: "Hiện tại", type: "boolean" },
      { key: "sort_order", label: "Thứ tự", type: "number" },
    ],
    orderBy: [{ column: "sort_order", ascending: true }],
    searchFields: ["title", "year"],
    defaults: { current: false, sort_order: 0 },
    fields: [
      { key: "year", label: "Năm / giai đoạn", type: "text", required: true, placeholder: "VD: 2023 - nay" },
      { key: "title", label: "Tiêu đề", type: "text", required: true },
      { key: "description", label: "Mô tả", type: "textarea", rows: 4 },
      { key: "current", label: "Đang làm", type: "boolean", side: true },
      { key: "sort_order", label: "Thứ tự", type: "number", side: true },
    ],
  },

  settings: {
    key: "settings",
    table: "site_settings",
    label: "Cài đặt site",
    singular: "cài đặt",
    description: "Thông tin chung: tên, liên hệ, mạng xã hội.",
    titleField: "name",
    singleton: true,
    listSelect: "id, name",
    listColumns: [{ key: "name", label: "Tên" }],
    orderBy: [{ column: "id", ascending: true }],
    searchFields: [],
    fields: [
      { key: "name", label: "Tên hiển thị", type: "text" },
      { key: "alt_names", label: "Tên gọi khác", type: "tags" },
      { key: "tagline", label: "Tagline", type: "text" },
      { key: "hero_title", label: "Hero title", type: "text", help: "3 dòng, ngăn cách bằng dấu |" },
      { key: "hero_subtitle", label: "Hero subtitle", type: "textarea", rows: 3 },
      { key: "email", label: "Email", type: "text" },
      { key: "zalo", label: "Zalo", type: "text" },
      { key: "social_links.linkedin", label: "LinkedIn", type: "url" },
      { key: "social_links.facebook", label: "Facebook", type: "url" },
      { key: "social_links.tiktok", label: "TikTok", type: "url" },
      { key: "social_links.youtube", label: "YouTube", type: "url" },
      { key: "social_links.instagram", label: "Instagram", type: "url" },
      { key: "social_links.threads", label: "Threads", type: "url" },
      { key: "photo_url", label: "Ảnh chân dung", type: "image", folder: "site", side: true },
      { key: "cv_file_url", label: "File CV (công khai)", type: "fileUrl", folder: "site", side: true },
      { key: "available_for_work", label: "Đang nhận việc", type: "boolean", side: true },
    ],
  },
};

export function getResource(key: string): ResourceConfig | null {
  return (RESOURCES as Record<string, ResourceConfig>)[key] || null;
}

export const ADMIN_BASE = "/account/admin";
