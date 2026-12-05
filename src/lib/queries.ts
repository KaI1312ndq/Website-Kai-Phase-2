/**
 * Truy vấn nội dung công khai từ Postgres (thay GROQ/Sanity).
 * Giữ tên hàm + hình dạng dữ liệu gần với bản Sanity cũ (vd `slug: { current }`, `_id`)
 * để các trang không phải đổi nhiều. Ảnh trả về dạng URL (`coverUrl`, `logoUrl`...).
 *
 * Hàm đọc danh sách công khai không ném lỗi (log + trả rỗng) để build/ISR không vỡ khi DB tạm lỗi.
 */
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { ContentJSON } from "@/lib/content/render";

type Row = Record<string, any>;

function db() {
  return getSupabaseAdmin();
}

async function safe<T>(label: string, fallback: T, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.error(`[queries] ${label} failed:`, err instanceof Error ? err.message : err);
    return fallback;
  }
}

function check<T>(res: { data: T | null; error: any }): T {
  if (res.error) throw new Error(res.error.message || String(res.error));
  return res.data as T;
}

const nowIso = () => new Date().toISOString();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): s is string => typeof s === "string" && UUID_RE.test(s);

// ── Kiểu dữ liệu trả về ──
export type PostCard = {
  _id: string;
  _updatedAt: string;
  title: string;
  slug: { current: string };
  excerpt: string | null;
  coverUrl: string | null;
  coverAlt: string | null;
  category: string | null;
  readTime: number | null;
  publishedAt: string | null;
  updatedAt: string | null;
  featured: boolean;
  featuredOrder: number | null;
  tags: string[];
  viewCount: number;
  likeCount: number;
};

export type PostFull = PostCard & {
  seoTitle: string | null;
  seoDescription: string | null;
  contentJson: ContentJSON | null;
  contentHtml: string;
};

const POST_CARD_COLS =
  "id, slug, title, excerpt, cover_url, cover_alt, category, read_time, published_at, updated_at, featured, featured_order, tags, view_count, like_count";

function toPostCard(r: Row): PostCard {
  return {
    _id: r.id,
    _updatedAt: r.updated_at,
    title: r.title,
    slug: { current: r.slug },
    excerpt: r.excerpt ?? null,
    coverUrl: r.cover_url ?? null,
    coverAlt: r.cover_alt ?? null,
    category: r.category ?? null,
    readTime: r.read_time ?? null,
    publishedAt: r.published_at ?? null,
    updatedAt: r.updated_at ?? null,
    featured: !!r.featured,
    featuredOrder: r.featured_order ?? null,
    tags: Array.isArray(r.tags) ? r.tags : [],
    viewCount: r.view_count ?? 0,
    likeCount: r.like_count ?? 0,
  };
}

/** Bài đang hiển thị công khai: published/scheduled và đã tới giờ đăng. */
function publicPosts(cols: string, opts: { count?: "exact" } = {}) {
  return db()
    .from("posts")
    .select(cols, opts.count ? { count: opts.count } : undefined)
    .in("status", ["published", "scheduled"])
    .lte("published_at", nowIso());
}

/** Từ khoá tìm kiếm -> tsquery prefix (bỏ dấu, khớp cột search đã unaccent). */
export function toTsQuery(input: string): string | null {
  const words = input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0)
    .slice(0, 8);
  if (words.length === 0) return null;
  return words.map((w) => `${w}:*`).join(" & ");
}

// ── Settings ──
export type SiteSettings = {
  name: string | null;
  altNames: string[];
  tagline: string | null;
  heroTitle: string | null;
  heroSubtitle: string | null;
  email: string | null;
  zalo: string | null;
  linkedin: string | null;
  photoUrl: string | null;
  cvFileUrl: string | null;
  availableForWork: boolean;
  socialLinks: Record<string, string>;
};

export async function getSettings(): Promise<SiteSettings | null> {
  return safe("getSettings", null, async () => {
    const r = check(await db().from("site_settings").select("*").eq("id", 1).maybeSingle()) as Row | null;
    if (!r) return null;
    const social = (r.social_links || {}) as Record<string, string>;
    return {
      name: r.name,
      altNames: r.alt_names || [],
      tagline: r.tagline,
      heroTitle: r.hero_title,
      heroSubtitle: r.hero_subtitle,
      email: r.email,
      zalo: r.zalo,
      linkedin: social.linkedin || null,
      photoUrl: r.photo_url,
      cvFileUrl: r.cv_file_url,
      availableForWork: r.available_for_work !== false,
      socialLinks: social,
    };
  });
}

// ── Posts ──
export async function getPosts(limit = 10): Promise<PostCard[]> {
  return safe("getPosts", [], async () => {
    const rows = check(await publicPosts(POST_CARD_COLS).order("published_at", { ascending: false }).limit(limit)) as Row[];
    return rows.map(toPostCard);
  });
}

export async function getPaginatedPosts({
  page = 1,
  perPage = 9,
  category,
  search,
  tag,
}: { page?: number; perPage?: number; category?: string; search?: string; tag?: string }) {
  const empty = { posts: [] as PostCard[], total: 0, totalPages: 0, page, perPage, categoryCounts: {} as Record<string, number> };
  return safe("getPaginatedPosts", empty, async () => {
    const start = (page - 1) * perPage;
    let q = publicPosts(POST_CARD_COLS, { count: "exact" });
    if (category && category !== "all") q = q.eq("category", category);
    if (tag) q = q.contains("tags", [tag]);
    const tsq = search ? toTsQuery(search) : null;
    if (tsq) q = q.textSearch("search", tsq, { config: "simple" });
    const [listRes, catRes] = await Promise.all([
      q.order("published_at", { ascending: false }).range(start, start + perPage - 1),
      publicPosts("category").not("category", "is", null),
    ]);
    if (listRes.error) throw new Error(listRes.error.message);
    const total = listRes.count || 0;
    const counts: Record<string, number> = {};
    for (const r of (catRes.data || []) as Row[]) {
      if (r.category) counts[r.category] = (counts[r.category] || 0) + 1;
    }
    return {
      posts: ((listRes.data || []) as Row[]).map(toPostCard),
      total,
      totalPages: Math.ceil(total / perPage),
      page,
      perPage,
      categoryCounts: counts,
    };
  });
}

export async function getPostsByCategories(categories: string[], limit = 30): Promise<PostCard[]> {
  if (!categories || categories.length === 0) return [];
  return safe("getPostsByCategories", [], async () => {
    const rows = check(
      await publicPosts(POST_CARD_COLS).in("category", categories).order("published_at", { ascending: false }).limit(limit),
    ) as Row[];
    return rows.map(toPostCard);
  });
}

export async function getPopularTags(limit = 12) {
  return safe("getPopularTags", [] as Array<{ tag: string; count: number }>, async () => {
    const rows = check(await publicPosts("tags")) as Row[];
    const counts: Record<string, number> = {};
    for (const r of rows) {
      for (const t of r.tags || []) {
        if (typeof t === "string" && t.trim()) counts[t.trim()] = (counts[t.trim()] || 0) + 1;
      }
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([tag, count]) => ({ tag, count }));
  });
}

export async function getFeaturedPosts(): Promise<PostCard[]> {
  return safe("getFeaturedPosts", [], async () => {
    const rows = check(
      await publicPosts(POST_CARD_COLS)
        .eq("featured", true)
        .order("featured_order", { ascending: true, nullsFirst: false })
        .order("published_at", { ascending: false })
        .limit(3),
    ) as Row[];
    return rows.map(toPostCard);
  });
}

/** Bài công khai theo slug. Trả null nếu chưa xuất bản. */
export async function getPost(slug: string): Promise<PostFull | null> {
  const r = check(
    await publicPosts(`${POST_CARD_COLS}, seo_title, seo_description, content_json, content_html`).eq("slug", slug).maybeSingle(),
  ) as Row | null;
  if (!r) return null;
  return {
    ...toPostCard(r),
    seoTitle: r.seo_title ?? null,
    seoDescription: r.seo_description ?? null,
    contentJson: r.content_json ?? null,
    contentHtml: r.content_html || "",
  };
}

export async function getMostReadPosts(limit = 5): Promise<PostCard[]> {
  return safe("getMostReadPosts", [], async () => {
    const rows = check(
      await publicPosts(POST_CARD_COLS).gt("view_count", 0).order("view_count", { ascending: false }).limit(limit),
    ) as Row[];
    return rows.map(toPostCard);
  });
}

export async function getRelatedPosts(category: string | null | undefined, currentSlug: string, limit = 4): Promise<PostCard[]> {
  return safe("getRelatedPosts", [], async () => {
    let q = publicPosts(POST_CARD_COLS).neq("slug", currentSlug);
    if (category) q = q.eq("category", category);
    const rows = check(await q.order("published_at", { ascending: false }).limit(limit)) as Row[];
    if (rows.length === 0 && category) return getRelatedPosts(null, currentSlug, limit);
    return rows.map(toPostCard);
  });
}

// ── Shop ──
export type ProductCard = {
  _id: string;
  title: string;
  slug: { current: string };
  shortDescription: string | null;
  bullets: string[];
  price: number;
  category: string | null;
  coverUrl: string | null;
  mockupUrls: string[];
  previewFileUrl: string | null;
  hasMasterFile: boolean;
  contentHtml: string;
};

function toProduct(r: Row): ProductCard {
  return {
    _id: r.id,
    title: r.title,
    slug: { current: r.slug },
    shortDescription: r.short_description ?? null,
    bullets: r.bullets || [],
    price: Number(r.price) || 0,
    category: r.category ?? null,
    coverUrl: r.cover_url ?? null,
    mockupUrls: r.mockup_urls || [],
    previewFileUrl: r.preview_file_url ?? null,
    hasMasterFile: !!r.master_file_path,
    contentHtml: r.content_html || "",
  };
}

const PRODUCT_COLS =
  "id, slug, title, short_description, bullets, price, category, cover_url, mockup_urls, preview_file_url, master_file_path, content_html, sort_order";

export async function getActiveProducts(): Promise<ProductCard[]> {
  return safe("getActiveProducts", [], async () => {
    const rows = check(await db().from("products").select(PRODUCT_COLS).eq("active", true).order("sort_order")) as Row[];
    return rows.map(toProduct);
  });
}

export type ProductReviewCard = {
  _id: string;
  reviewerName: string;
  reviewerRole: string | null;
  reviewerAvatar: string | null;
  rating: number;
  content: string;
  verified: boolean;
  featured: boolean;
  date: string;
};

export async function getProductBySlug(slug: string) {
  const r = check(await db().from("products").select(PRODUCT_COLS).eq("slug", slug).eq("active", true).maybeSingle()) as Row | null;
  if (!r) return null;
  const [reviewsRes, relatedRes] = await Promise.all([
    db()
      .from("product_testimonials")
      .select("*")
      .eq("product_id", r.id)
      .order("featured", { ascending: false })
      .order("review_date", { ascending: false })
      .limit(10),
    db().from("products").select(PRODUCT_COLS).eq("active", true).neq("id", r.id).order("sort_order").limit(4),
  ]);
  const reviews: ProductReviewCard[] = ((reviewsRes.data || []) as Row[]).map((x) => ({
    _id: x.id,
    reviewerName: x.reviewer_name,
    reviewerRole: x.reviewer_role,
    reviewerAvatar: x.reviewer_avatar,
    rating: x.rating,
    content: x.content,
    verified: !!x.verified,
    featured: !!x.featured,
    date: x.review_date,
  }));
  return {
    ...toProduct(r),
    reviews,
    relatedProducts: ((relatedRes.data || []) as Row[]).map(toProduct),
  };
}

export async function getAllProductSlugs(): Promise<string[]> {
  return safe("getAllProductSlugs", [], async () => {
    const rows = check(await db().from("products").select("slug").eq("active", true)) as Row[];
    return rows.map((r) => r.slug);
  });
}

/**
 * Sản phẩm theo id. Nhận cả uuid mới lẫn _id Sanity cũ (giỏ hàng / đơn cũ còn lưu id Sanity).
 */
export async function getProductsByIds(ids: string[], opts: { activeOnly?: boolean } = {}) {
  const clean = Array.from(new Set(ids.filter((x) => typeof x === "string" && x.length > 0 && x.length < 100)));
  if (clean.length === 0) return [] as Row[];
  const uuids = clean.filter(isUuid);
  const legacy = clean.filter((x) => !isUuid(x) && /^[A-Za-z0-9._-]+$/.test(x));
  const parts: string[] = [];
  if (uuids.length) parts.push(`id.in.(${uuids.join(",")})`);
  if (legacy.length) parts.push(`sanity_id.in.(${legacy.map((x) => `"${x}"`).join(",")})`);
  if (parts.length === 0) return [] as Row[];
  let q = db().from("products").select("id, sanity_id, slug, title, price, active, master_file_path, master_file_name").or(parts.join(","));
  if (opts.activeOnly) q = q.eq("active", true);
  return check(await q) as Row[];
}

// ── Orders (Supabase) ──
export type OrderShape = {
  _id: string;
  orderNumber: string;
  customer: { name: string; email: string; phone: string };
  items: Array<{ _key: string; product: { _ref: string }; title: string; price: number }>;
  subtotal: number;
  discount: number;
  total: number;
  voucherCode: string | null;
  voucherDiscount: number;
  paymentStatus: string;
  deliveryStatus: string;
  downloadToken: string | null;
  downloadExpiresAt: string | null;
  createdAt: string;
  paidAt: string | null;
  deliveredAt: string | null;
};

function rowToOrder(o: Record<string, unknown>, items: Array<Record<string, unknown>> = []): OrderShape | null {
  if (!o) return null;
  return {
    _id: String(o.id),
    orderNumber: String(o.order_number),
    customer: {
      name: String(o.customer_name || ""),
      email: String(o.customer_email || ""),
      phone: String(o.customer_phone || ""),
    },
    items: items.map((it) => ({
      _key: String(it.id),
      product: { _ref: String(it.product_sanity_id) },
      title: String(it.title_snapshot),
      price: Number(it.price_snapshot),
    })),
    subtotal: Number(o.subtotal || 0),
    discount: Number(o.discount || 0),
    total: Number(o.total || 0),
    voucherCode: o.voucher_code ? String(o.voucher_code) : null,
    voucherDiscount: Number(o.voucher_discount || 0),
    paymentStatus: String(o.payment_status || "unpaid"),
    deliveryStatus: String(o.delivery_status || "pending"),
    downloadToken: o.download_token ? String(o.download_token) : null,
    downloadExpiresAt: o.download_expires_at ? String(o.download_expires_at) : null,
    createdAt: String(o.created_at),
    paidAt: o.paid_at ? String(o.paid_at) : null,
    deliveredAt: o.delivered_at ? String(o.delivered_at) : null,
  };
}

export async function getOrderByNumber(orderNumber: string) {
  const sb = db();
  const { data: order } = await sb.from("orders").select("*").eq("order_number", orderNumber).maybeSingle();
  if (!order) return null;
  const { data: items } = await sb
    .from("order_items")
    .select("id, product_sanity_id, title_snapshot, price_snapshot, qty")
    .eq("order_id", order.id as string);
  return rowToOrder(order, items || []);
}

export async function getOrdersForUser({ clerkUserId, email }: { clerkUserId?: string | null; email?: string | null }) {
  const sb = db();
  let query = sb.from("orders").select("*").order("created_at", { ascending: false });
  if (clerkUserId && email) {
    query = query.or(`user_id.eq.${clerkUserId},customer_email.eq.${email.toLowerCase()}`);
  } else if (clerkUserId) {
    query = query.eq("user_id", clerkUserId);
  } else if (email) {
    query = query.eq("customer_email", email.toLowerCase());
  } else {
    return [];
  }
  const { data: orders } = await query;
  if (!orders || orders.length === 0) return [];
  const orderIds = orders.map((o) => o.id as string);
  const { data: items } = await sb
    .from("order_items")
    .select("id, order_id, product_sanity_id, title_snapshot, price_snapshot, qty")
    .in("order_id", orderIds);
  return orders.map((o) => rowToOrder(o, (items || []).filter((it) => it.order_id === o.id)));
}

/**
 * Đơn theo download token + danh sách file. URL tải đi qua /api/shop/download/<token>/<productId>
 * (kiểm tra token/hạn rồi mới cấp signed URL ngắn hạn từ bucket private-files).
 */
export async function getOrderByDownloadToken(downloadToken: string) {
  const sb = db();
  const { data: order } = await sb.from("orders").select("*").eq("download_token", downloadToken).maybeSingle();
  if (!order) return null;
  const { data: items } = await sb.from("order_items").select("product_sanity_id, title_snapshot").eq("order_id", order.id as string);
  const products = await getProductsByIds((items || []).map((it) => String(it.product_sanity_id)));
  const files = (items || []).map((it) => {
    const p = products.find((pp) => pp.id === it.product_sanity_id || pp.sanity_id === it.product_sanity_id);
    return {
      title: String(it.title_snapshot),
      masterFileUrl: p?.master_file_path
        ? `/api/shop/download/${encodeURIComponent(downloadToken)}/${p.id}`
        : undefined,
      masterFileName: p?.master_file_name || (p?.master_file_path ? String(p.master_file_path).split("/").pop() : undefined),
    };
  });
  return {
    _id: order.id,
    orderNumber: order.order_number,
    customer: { name: order.customer_name, email: order.customer_email, phone: order.customer_phone },
    items: (items || []).map((it) => ({ title: it.title_snapshot })),
    paymentStatus: order.payment_status,
    deliveryStatus: order.delivery_status,
    downloadExpiresAt: order.download_expires_at,
    files,
  };
}

// ── Comments (Supabase) ──
export async function getCommentsForPost(postId: string) {
  const { data } = await db()
    .from("comments")
    .select("id, guest_name, user_id, body, created_at, parent_id")
    .eq("post_sanity_id", postId)
    .eq("approved", true)
    .order("created_at", { ascending: true });
  return (data || []).map((c: any) => ({
    _id: c.id,
    authorName: c.guest_name || "User",
    content: c.body,
    createdAt: c.created_at,
    parentId: c.parent_id,
  }));
}

// ── Vouchers ──
export type VoucherRow = {
  _id: string;
  code: string;
  displayName: string | null;
  description: string | null;
  type: "percent" | "fixed";
  value: number;
  visibility: "public" | "private";
  active: boolean;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
  minOrderValue: number | null;
};

function toVoucher(r: Row): VoucherRow {
  return {
    _id: r.id,
    code: r.code,
    displayName: r.display_name,
    description: r.description,
    type: r.type,
    value: Number(r.value) || 0,
    visibility: r.visibility,
    active: !!r.active,
    expiresAt: r.expires_at,
    maxUses: r.max_uses,
    usedCount: r.used_count || 0,
    minOrderValue: r.min_order_value == null ? null : Number(r.min_order_value),
  };
}

export async function getVoucherByCode(code: string): Promise<VoucherRow | null> {
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{1,40}$/.test(clean)) return null;
  const r = check(await db().from("vouchers").select("*").ilike("code", clean).maybeSingle()) as Row | null;
  return r ? toVoucher(r) : null;
}

export async function getPublicVouchers(): Promise<VoucherRow[]> {
  return safe("getPublicVouchers", [], async () => {
    const rows = check(
      await db()
        .from("vouchers")
        .select("*")
        .eq("active", true)
        .eq("visibility", "public")
        .or(`expires_at.is.null,expires_at.gt.${nowIso()}`)
        .order("value", { ascending: false })
        .limit(12),
    ) as Row[];
    return rows
      .filter((r) => r.max_uses == null || (r.used_count || 0) < r.max_uses)
      .slice(0, 6)
      .map(toVoucher);
  });
}

// ── Case Studies ──
export type CaseStudy = {
  _id: string;
  title: string;
  slug: { current: string };
  brand: string | null;
  coverUrl: string | null;
  platforms: string[];
  category: string | null;
  role: string | null;
  headline: string | null;
  headlineLabel: string | null;
  description: string | null;
  award: string | null;
  tags: string[];
  featured: boolean;
  contentHtml: string;
  updatedAt: string | null;
};

function toCaseStudy(r: Row): CaseStudy {
  return {
    _id: r.id,
    title: r.title,
    slug: { current: r.slug },
    brand: r.brand,
    coverUrl: r.cover_url,
    platforms: r.platforms || [],
    category: r.category,
    role: r.role,
    headline: r.headline,
    headlineLabel: r.headline_label,
    description: r.description,
    award: r.award,
    tags: r.tags || [],
    featured: !!r.featured,
    contentHtml: r.content_html || "",
    updatedAt: r.updated_at,
  };
}

export async function getCaseStudies(): Promise<CaseStudy[]> {
  return safe("getCaseStudies", [], async () => {
    const rows = check(
      await db().from("case_studies").select("*").eq("published", true).order("sort_order"),
    ) as Row[];
    return rows.map(toCaseStudy);
  });
}

export async function getCaseStudy(slug: string): Promise<CaseStudy | null> {
  const r = check(await db().from("case_studies").select("*").eq("slug", slug).eq("published", true).maybeSingle()) as Row | null;
  return r ? toCaseStudy(r) : null;
}

// ── Testimonials ──
export async function getTestimonials() {
  return safe("getTestimonials", [] as any[], async () => {
    const rows = check(await db().from("testimonials").select("*").eq("published", true).order("sort_order")) as Row[];
    return rows.map((r) => ({
      _id: r.id,
      name: r.name,
      role: r.role,
      company: r.company,
      avatarUrl: r.avatar_url,
      content: r.content,
      rating: r.rating,
    }));
  });
}

// ── Brands ──
export async function getBrands() {
  return safe("getBrands", [] as any[], async () => {
    const rows = check(await db().from("brands").select("*").eq("featured", true).order("sort_order")) as Row[];
    return rows.map((r) => ({ _id: r.id, name: r.name, logoUrl: r.logo_url, url: r.url }));
  });
}

// ── Timeline ──
export async function getTimeline() {
  return safe("getTimeline", [] as any[], async () => {
    const rows = check(await db().from("timeline_items").select("*").order("sort_order")) as Row[];
    return rows.map((r) => ({ _id: r.id, year: r.year, title: r.title, description: r.description, current: !!r.current }));
  });
}
