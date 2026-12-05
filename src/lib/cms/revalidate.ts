import "server-only";
import { revalidatePath } from "next/cache";

export type ResourceKey =
  | "posts"
  | "case-studies"
  | "products"
  | "product-testimonials"
  | "vouchers"
  | "testimonials"
  | "brands"
  | "timeline"
  | "settings"
  | "media";

function safe(path: string, type?: "page" | "layout") {
  try {
    if (type) revalidatePath(path, type);
    else revalidatePath(path);
  } catch {
    /* ngoài request context (script) thì bỏ qua */
  }
}

/** Làm mới cache ISR các trang công khai liên quan sau khi admin lưu. */
export function revalidateResource(resource: ResourceKey, opts: { slug?: string | null; oldSlug?: string | null } = {}) {
  switch (resource) {
    case "posts":
      safe("/");
      safe("/blog");
      safe("/blog/[slug]", "page");
      safe("/[pillar]", "page");
      if (opts.slug) safe(`/blog/${opts.slug}`);
      if (opts.oldSlug && opts.oldSlug !== opts.slug) safe(`/blog/${opts.oldSlug}`);
      safe("/blog/feed.xml");
      safe("/sitemap.xml");
      break;
    case "case-studies":
      safe("/");
      safe("/case-study/[slug]", "page");
      if (opts.slug) safe(`/case-study/${opts.slug}`);
      safe("/sitemap.xml");
      break;
    case "products":
    case "product-testimonials":
      safe("/shop");
      safe("/shop/[slug]", "page");
      if (opts.slug) safe(`/shop/${opts.slug}`);
      safe("/sitemap.xml");
      break;
    case "vouchers":
      safe("/shop");
      safe("/checkout");
      break;
    case "testimonials":
    case "brands":
    case "timeline":
      safe("/");
      break;
    case "settings":
      safe("/", "layout");
      break;
    case "media":
      break;
  }
}
