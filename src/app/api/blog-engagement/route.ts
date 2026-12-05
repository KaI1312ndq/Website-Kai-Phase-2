import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/queries";

/**
 * Blog engagement API:
 *   POST /api/blog-engagement
 *     { postId: string (posts.id), action: 'view' | 'like' | 'unlike' }
 *
 * View: chống đếm trùng theo IP (10 phút). Like: client nhớ trạng thái bằng localStorage.
 * Đếm nguyên tử qua hàm SQL increment_post_counter (migration 0009).
 */

const VIEW_DEBOUNCE_MS = 10 * 60 * 1000;
const LIKE_DEBOUNCE_MS = 5 * 1000;
const BUCKET = new Map<string, number>(); // key -> expiresAt

function debounce(key: string, ms: number): boolean {
  const now = Date.now();
  const expiresAt = BUCKET.get(key);
  if (expiresAt && expiresAt > now) return false;
  BUCKET.set(key, now + ms);
  if (BUCKET.size > 5000) {
    for (const [k, v] of BUCKET) if (v < now) BUCKET.delete(k);
  }
  return true;
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const body = await req.json().catch(() => null);
    const { postId, action } = body || {};

    if (!isUuid(postId)) {
      return NextResponse.json({ error: "postId không hợp lệ" }, { status: 400 });
    }

    let field: "view" | "like";
    let delta = 1;
    if (action === "view") {
      if (!debounce(`v:${ip}:${postId}`, VIEW_DEBOUNCE_MS)) return NextResponse.json({ ok: true, deduped: true });
      field = "view";
    } else if (action === "like" || action === "unlike") {
      if (!debounce(`l:${ip}:${postId}`, LIKE_DEBOUNCE_MS)) return NextResponse.json({ ok: true, deduped: true });
      field = "like";
      delta = action === "like" ? 1 : -1;
    } else {
      return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }

    const { data, error } = await getSupabaseAdmin().rpc("increment_post_counter", {
      p_post_id: postId,
      p_field: field,
      p_delta: delta,
    });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, count: data });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Unknown error" }, { status: 500 });
  }
}
