// Email khoá học qua Resend (cùng sender với email giao file shop).
import "server-only";
import { Resend } from "resend";
import { formatVnd } from "./format";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.nguyenducquang.website";
const FROM = process.env.RESEND_FROM_COURSES || "Nguyễn Đức Quảng <noreply@nguyenducquang.website>";
const REPLY_TO = "qforwork13@gmail.com";
export const KAI_EMAIL = process.env.CONTACT_EMAIL || "qforwork13@gmail.com";

export function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] || c));
}

function layout(title: string, heading: string, intro: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="vi"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f5f7fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f5f7fb;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
<tr><td style="background:linear-gradient(135deg,#146ef5 0%,#7a3dff 100%);padding:32px 32px 24px;color:white;">
<div style="font-size:13px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;opacity:0.85;margin-bottom:6px;">nguyenducquang.website</div>
<h1 style="margin:0;font-size:24px;font-weight:800;line-height:1.2;">${heading}</h1>
<p style="margin:8px 0 0;opacity:0.9;font-size:15px;">${intro}</p>
</td></tr>
<tr><td style="padding:28px 32px;font-size:14px;line-height:1.65;color:#333;">${body}</td></tr>
<tr><td style="padding:16px 32px 28px;border-top:1px solid #eee;font-size:12px;color:#888;">Có câu hỏi? Trả lời email này hoặc nhắn Zalo 0868 464 658.</td></tr>
</table>
<p style="margin:24px 0 0;font-size:11px;color:#aaa;">© ${new Date().getFullYear()} Nguyễn Đức Quảng</p>
</td></tr></table></body></html>`;
}

function button(href: string, label: string): string {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:20px auto 8px;"><tr><td align="center" style="border-radius:10px;background:linear-gradient(135deg,#146ef5 0%,#7a3dff 100%);">
<a href="${href}" style="display:inline-block;padding:14px 32px;color:white;text-decoration:none;font-weight:700;font-size:16px;border-radius:10px;">${escapeHtml(label)}</a></td></tr></table>`;
}

function rows(fields: Record<string, string>): string {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;margin:8px 0 16px;">${Object.entries(fields)
    .map(([k, v]) => `<tr><td style="padding:8px 10px;border-bottom:1px solid #f0f0f0;color:#666;white-space:nowrap;vertical-align:top;">${escapeHtml(k)}</td><td style="padding:8px 10px;border-bottom:1px solid #f0f0f0;color:#111;font-weight:600;">${escapeHtml(v).replace(/\n/g, "<br/>")}</td></tr>`)
    .join("")}</table>`;
}

export async function sendEmail(opts: { to: string | string[]; subject: string; html: string; replyTo?: string }): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, error: "RESEND_API_KEY chưa đặt" };
  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: FROM,
      to: Array.isArray(opts.to) ? opts.to : [opts.to],
      subject: opts.subject,
      html: opts.html,
      replyTo: opts.replyTo || REPLY_TO,
    });
    if (error) return { ok: false, error: typeof error === "string" ? error : error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Email xác nhận ghi danh khoá online sau khi thanh toán thành công. */
export async function sendEnrollmentEmail(p: { to: string; name?: string | null; courseTitle: string; courseSlug: string; amount: number; orderCode: number }) {
  const learnUrl = `${SITE_URL}/learn/${p.courseSlug}`;
  const html = layout(
    `Ghi danh thành công - ${p.courseTitle}`,
    `Chào mừng ${escapeHtml(p.name || "bạn")} vào khoá học!`,
    `Thanh toán đơn <strong>#${p.orderCode}</strong> đã được xác nhận.`,
    `<p style="margin:0 0 12px;">Bạn đã có quyền học <strong>${escapeHtml(p.courseTitle)}</strong>. Đăng nhập bằng đúng tài khoản đã mua để vào học bất cứ lúc nào.</p>
${rows({ "Khoá học": p.courseTitle, "Mã đơn": `#${p.orderCode}`, "Số tiền": formatVnd(p.amount) })}
${button(learnUrl, "Vào học ngay")}
<p style="margin:12px 0 0;font-size:13px;color:#666;">Danh sách khoá đã mua luôn có ở <a href="${SITE_URL}/account/courses" style="color:#146ef5;">Tài khoản -> Khoá học của tôi</a>.</p>`,
  );
  return sendEmail({ to: p.to, subject: `Ghi danh thành công: ${p.courseTitle}`, html });
}

/** Báo Kai có thanh toán khoá học mới. */
export async function sendPaymentNoticeToKai(p: { courseTitle: string; amount: number; orderCode: number; email?: string | null; method: string; confirmedBy: string }) {
  const html = layout(
    `Thanh toán khoá học #${p.orderCode}`,
    "Có học viên mới",
    `${escapeHtml(p.courseTitle)} · ${formatVnd(p.amount)}`,
    rows({ "Khoá học": p.courseTitle, "Mã đơn": `#${p.orderCode}`, "Số tiền": formatVnd(p.amount), Email: p.email || "-", "Phương thức": p.method, "Xác nhận bởi": p.confirmedBy }) +
      button(`${SITE_URL}/account/admin/courses/payments`, "Mở trang thanh toán"),
  );
  return sendEmail({ to: KAI_EMAIL, subject: `[Khoá học] Thanh toán mới #${p.orderCode} - ${p.courseTitle}`, html });
}

/** Xác nhận cho người đăng ký lớp offline. */
export async function sendApplicationConfirmEmail(p: { to: string; name: string; courseTitle: string; runName?: string | null; landingUrl: string }) {
  const html = layout(
    `Đã nhận đăng ký - ${p.courseTitle}`,
    `Cảm ơn ${escapeHtml(p.name)} đã đăng ký!`,
    `${escapeHtml(p.courseTitle)}${p.runName ? ` · ${escapeHtml(p.runName)}` : ""}`,
    `<p style="margin:0 0 12px;">Mình đã nhận được đăng ký của bạn. Trong vòng <strong>24 giờ</strong> mình sẽ liên hệ qua Zalo/điện thoại để đặt lịch quick meet 15 phút, cùng kiểm tra khoá có phù hợp với bạn không.</p>
<p style="margin:0 0 12px;">Đăng ký chưa phải thanh toán. Bạn chỉ chuyển khoản sau khi 2 bên cùng xác nhận.</p>
${button(p.landingUrl, "Xem lại thông tin khoá")}`,
  );
  return sendEmail({ to: p.to, subject: `Đã nhận đăng ký: ${p.courseTitle}`, html });
}

/** Báo Kai có đơn đăng ký offline mới. */
export async function sendApplicationNoticeToKai(p: { courseTitle: string; runName?: string | null; fields: Record<string, string>; replyTo?: string }) {
  const html = layout(
    `Đăng ký mới - ${p.courseTitle}`,
    "Đơn đăng ký lớp offline mới",
    `${escapeHtml(p.courseTitle)}${p.runName ? ` · ${escapeHtml(p.runName)}` : ""}`,
    rows(p.fields) + button(`${SITE_URL}/account/admin/courses/applications`, "Mở danh sách đăng ký"),
  );
  return sendEmail({
    to: KAI_EMAIL,
    subject: `[${p.courseTitle}${p.runName ? ` · ${p.runName}` : ""}] Đăng ký mới - ${p.fields["Họ tên"] || ""}`,
    html,
    replyTo: p.replyTo,
  });
}
