import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const runtime = "nodejs";
export const alt = "Nguyễn Đức Quảng (Kai) - Ecom Growth, Performance Marketing, Leader & Mentor";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/* Thẻ chia sẻ link trang chủ (Zalo, Messenger, LinkedIn).
   - Chân dung THẬT (assets/og/kai-portrait.png, đã tách nền) đặt trong vầng sáng của nền nghệ thuật (kai-bg.jpg, Codex vẽ, không chữ).
   - Font Be Vietnam Pro (SIL OFL 1.1) đọc từ assets/og: Satori không có font hệ thống, thiếu font thì dấu tiếng Việt lệch.
   - Ảnh nhỏ trên chat chỉ còn ~200px: mặt người + tiêu đề lớn là thứ còn đọc được. */
const dir = join(process.cwd(), "assets", "og");
const file = (n: string) => readFileSync(join(dir, n));
const dataUrl = (n: string, mime: string) => `data:${mime};base64,${file(n).toString("base64")}`;
const GRAD = "linear-gradient(120deg, #4ad6ff 0%, #146ef5 50%, #7a3dff 100%)";
const STATS = [
  { val: "5+", label: "Năm thực chiến" },
  { val: "60+", label: "Dự án Ecom" },
  { val: "10B+", label: "Ngân sách / tháng" },
  { val: "20+", label: "Mentees" },
];

export default async function OG() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#050a1f", color: "white", fontFamily: "Be Vietnam Pro" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={dataUrl("kai-bg.jpg", "image/jpeg")} width={1200} height={630} alt="" style={{ position: "absolute", top: 0, left: 0 }} />
        <div style={{ position: "absolute", top: 0, left: 0, width: 1200, height: 630, display: "flex", background: "linear-gradient(90deg, rgba(5,10,31,0.95) 0%, rgba(5,10,31,0.8) 45%, rgba(5,10,31,0) 70%)" }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={dataUrl("kai-portrait.png", "image/png")} height={600} width={480} alt="" style={{ position: "absolute", right: 36, bottom: 0 }} />
        <div style={{ position: "absolute", right: 0, bottom: 0, width: 600, height: 120, display: "flex", background: "linear-gradient(180deg, rgba(5,10,31,0) 0%, rgba(5,10,31,0.85) 100%)" }} />

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 64px", width: 760, height: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ width: 60, height: 60, borderRadius: 14, background: GRAD, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 34, fontWeight: 800, boxShadow: "0 8px 24px rgba(20,110,245,0.45)" }}>K</div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.01em" }}>Nguyễn Đức Quảng</div>
              <div style={{ fontSize: 16, fontWeight: 500, color: "rgba(255,255,255,0.6)" }}>Kai · Digital Marketing Manager @ UpBase</div>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", alignSelf: "flex-start", alignItems: "center", gap: 10, padding: "8px 16px", borderRadius: 999, background: "rgba(251,191,36,0.14)", border: "1px solid rgba(251,191,36,0.5)", fontSize: 18, fontWeight: 500, color: "#fde68a" }}>
              Gold · Best Commerce Campaign · TikTok Ad Awards 2024
            </div>
            <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.04, letterSpacing: "-0.035em", display: "flex", flexDirection: "column" }}>
              <span>Build teams.</span>
              <span>Scale brands.</span>
              <span style={{ display: "flex", gap: 18 }}>
                <span style={{ background: GRAD, backgroundClip: "text", color: "transparent" }}>Grow</span>
                <span>smarter.</span>
              </span>
            </div>
          </div>

          <div style={{ display: "flex", gap: 40 }}>
            {STATS.map((s) => (
              <div key={s.label} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <div style={{ fontSize: 38, fontWeight: 800, letterSpacing: "-0.02em", background: GRAD, backgroundClip: "text", color: "transparent" }}>{s.val}</div>
                <div style={{ fontSize: 16, fontWeight: 500, color: "rgba(255,255,255,0.6)" }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Be Vietnam Pro", data: file("BeVietnamPro-ExtraBold.ttf"), weight: 800, style: "normal" },
        { name: "Be Vietnam Pro", data: file("BeVietnamPro-Medium.ttf"), weight: 500, style: "normal" },
      ],
    }
  );
}
