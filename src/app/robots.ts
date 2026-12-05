import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.nguyenducquang.website";
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/studio/", "/api/", "/account/", "/admin/", "/checkout", "/shop/download/", "/shop/order/", "/theme-preview"] },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
