import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, jsonError } from "@/lib/cms/guard";
import { uploadMedia } from "@/lib/cms/media";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/queries";
import { revalidateResource } from "@/lib/cms/revalidate";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const CATEGORY_VISUALS: Record<string, string> = {
  "unit-economics": "stacked golden coin towers of varying heights, abstract upward trending shapes, geometric pie slice fragments, scale balancing two glowing orbs, no readable elements",
  "performance": "concentric target rings with arrow embedded in center, abstract ascending step formations, glowing trajectory curve sweeping upward, layered translucent panels with bar-shaped accents only",
  "tiktok": "vertical phone-shaped silhouette with play triangle in center, neon pink and cyan ring of light, abstract sound-wave ripples emanating outward, stacked vertical frame outlines",
  "shopee": "geometric shopping bag silhouette with orange ribbon handles, abstract cube product shapes floating, simple price tag outline shape, no logos no text",
  "ecom": "isometric storefront facade with window panels, stacked package cube shapes with directional arrow accents, abstract browser window outline shape with no content",
  "career": "ascending staircase silhouette in profile, person figure climbing upward, abstract glowing summit at top, trajectory arc rising diagonally",
  "psychology": "human head profile silhouette with glowing brain shape inside, abstract neural connection lines, four-quadrant grid pattern, thought-cloud silhouettes",
  "thue-cong-cu": "stacked golden coin columns, abstract document shape outline blank no lines, calculator silhouette with blank display panel, percentage swirl pattern",
  "tmdt-co-ban": "open book silhouette with abstract glowing pages, stacked building blocks forming foundation, lightbulb with glow rays, simple checkmark shape",
  "team-leadership": "three abstract person figures connected by glowing lines, prominent crown silhouette at center, organizational tree outline, handshake silhouette",
  "ads-scaling": "rocket silhouette launching diagonally upward with abstract smoke trail, multiplier curve sweeping up, glowing growth arrow",
  "mua-vu-sale": "festive ribbon banner shape, abstract gift box silhouettes stacked, calendar grid pattern blank cells, confetti particles, percentage swirl shape",
  "case-study-data": "magnifying glass silhouette over abstract bar and pie chart shapes, layered analytics panels with geometric shapes, investigation concept",
  "tam-ly-mindset": "glowing lightbulb with brain silhouette inside, mountain peak silhouette with flag, ascending arrow through clouds, transformation spiral",
  mindset: "lightbulb with glowing brain shape inside, motivation symbols, transformation spiral pattern, clarity radiating rays",
  leadership: "abstract chess piece silhouettes in strategic formation, beacon tower with light rays, compass rose shape, leader figure with team silhouettes",
};

function buildPrompt(category: string, customVisual?: string) {
  const visual = customVisual || CATEGORY_VISUALS[category] || "abstract business concept with geometric shapes, layered translucent panels, glowing accents, no readable elements";
  return `A minimalist modern flat vector illustration for the cover of an editorial blog post.

Subject matter to depict purely through symbols and shapes: ${visual}.

Art direction:
- Editorial illustration style, comparable to high-end tech publication covers (Stripe, Linear, Notion, Figma)
- Clean flat vector design with crisp geometric shapes and smooth gradients
- Color palette: electric blue (#146ef5), soft cyan (#7da9ff), navy accents, warm coral highlight (#ff7a59)
- Subtle ambient glow on focal element, soft long shadows for layered depth
- Balanced asymmetric composition with breathing room and negative space
- Premium minimal aesthetic - sophisticated, never cluttered

ABSOLUTE STRICT CONSTRAINTS:
- ZERO text, ZERO letters, ZERO digits, ZERO numbers, ZERO punctuation
- NO labels, NO captions, NO UI text, NO data values
- NO logos, NO watermarks, NO brand marks
- If a calculator/dashboard/document appears, its screen/face must be COMPLETELY BLANK
- Lines suggesting text on documents are FORBIDDEN

Avoid: photorealistic, painted, hand-drawn sketch, cluttered composition, generic stock imagery, 3D render.`;
}

/**
 * POST /api/admin/generate-cover
 *   { postId?: uuid, category?: string, customVisual?: string, quality?: "low"|"medium"|"high" }
 * Sinh ảnh bìa bằng OpenAI gpt-image-1, lưu vào bucket media. Có postId thì gán luôn posts.cover_url.
 */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard.res) return guard.res;

  const OPENAI_KEY = process.env.OPENAI_API_KEY;
  if (!OPENAI_KEY) return jsonError("Chưa cấu hình OPENAI_API_KEY", 500);

  const body = await req.json().catch(() => ({}));
  const { postId, customVisual } = body as { postId?: string; customVisual?: string };
  const quality = ["low", "medium", "high"].includes(body?.quality) ? body.quality : "medium";
  let category = typeof body?.category === "string" ? body.category : "";
  let slug = "cover";

  const sb = getSupabaseAdmin();
  if (postId) {
    if (!isUuid(postId)) return jsonError("postId không hợp lệ");
    const { data: post } = await sb.from("posts").select("slug, category").eq("id", postId).maybeSingle();
    if (!post) return jsonError("Không tìm thấy bài viết", 404);
    category = category || post.category || "";
    slug = post.slug || slug;
  }

  try {
    const prompt = buildPrompt(category, typeof customVisual === "string" ? customVisual.slice(0, 1000) : undefined);
    const genRes = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "gpt-image-1", prompt: prompt.slice(0, 4000), size: "1536x1024", quality, n: 1 }),
    });
    if (!genRes.ok) throw new Error(`OpenAI: ${(await genRes.text()).slice(0, 300)}`);
    const data = await genRes.json();
    const item = data?.data?.[0];

    let buffer: Buffer;
    if (item?.b64_json) buffer = Buffer.from(item.b64_json, "base64");
    else if (item?.url) buffer = Buffer.from(await (await fetch(item.url)).arrayBuffer());
    else throw new Error("OpenAI không trả ảnh");

    const media = await uploadMedia({
      buffer,
      filename: `${slug}-ai.png`,
      mime: "image/png",
      folder: "covers",
      createdBy: guard.userId,
    });

    if (postId) {
      const { error } = await sb.from("posts").update({ cover_url: media.url }).eq("id", postId);
      if (error) throw new Error(error.message);
      revalidateResource("posts", { slug });
    }
    return NextResponse.json({ ok: true, url: media.url, mediaId: media.id });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Lỗi tạo ảnh", 500);
  }
}
