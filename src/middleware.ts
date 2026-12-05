import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";

// Clerk đang dùng instance development: mọi request trang chưa có cookie bị 307 sang
// *.clerk.accounts.dev để "handshake". Googlebot/Bingbot không có cookie nên không bao giờ
// thấy nội dung (GSC báo noindex / không lập chỉ mục). Crawler vào trang công khai thì bỏ qua Clerk.
const BOT_UA =
  /googlebot|google-inspectiontool|googleother|storebot-google|adsbot-google|mediapartners-google|apis-google|bingbot|bingpreview|msnbot|duckduckbot|yandex|baiduspider|applebot|facebookexternalhit|facebot|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|zalo|whatsapp|petalbot|ahrefsbot|semrushbot|gptbot|oai-searchbot|chatgpt-user|perplexitybot|claudebot|claude-searchbot|ccbot|bytespider/i;

// Route cần biết người dùng ở server (auth()), luôn chạy Clerk.
const needsAuth = createRouteMatcher([
  "/api(.*)",
  "/trpc(.*)",
  "/account(.*)",
  "/admin(.*)",
  "/checkout(.*)",
  "/learn(.*)",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/tools/video/(.+)",
  "/tools/cv-builder/(.+)",
]);

const clerk = clerkMiddleware();

export default function middleware(req: NextRequest, ev: NextFetchEvent) {
  if (!needsAuth(req) && BOT_UA.test(req.headers.get("user-agent") || "")) {
    return NextResponse.next();
  }
  return clerk(req, ev);
}

export const config = {
  matcher: [
    // Run on all routes except Next.js internals, static assets, and SEO files
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|xml|txt)).*)",
    // Always run for API + tRPC routes
    "/(api|trpc)(.*)",
  ],
};
