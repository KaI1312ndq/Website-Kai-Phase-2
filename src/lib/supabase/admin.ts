import { createClient, SupabaseClient } from "@supabase/supabase-js";

let cached: SupabaseClient | null = null;

// Tự host trên M1: server gọi thẳng cổng nội bộ (SUPABASE_INTERNAL_URL, vd http://127.0.0.1:8200),
// còn URL trả cho trình duyệt / dịch vụ ngoài vẫn là NEXT_PUBLIC_SUPABASE_URL (https://sb.nguyenducquang.website).
function internalUrl(): string | undefined {
  return process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
}

export function getSupabaseAdmin(): SupabaseClient {
  if (cached) return cached;
  const url = internalUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Supabase env missing: NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY");
  }
  cached = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

// Đổi URL dựng từ cổng nội bộ (vd getPublicUrl) sang URL công khai.
export function toPublicSupabaseUrl(url: string): string {
  const internal = process.env.SUPABASE_INTERNAL_URL;
  const pub = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  if (!internal || !pub || !url.startsWith(internal)) return url;
  return pub.replace(/\/$/, "") + url.slice(internal.replace(/\/$/, "").length);
}
