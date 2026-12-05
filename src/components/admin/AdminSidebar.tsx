"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Icon from "@/components/icons/Icon";

type NavItem = { label: string; href: string; matchExact?: boolean };
type NavSection = { title: string; items: NavItem[] };

const NAV: NavSection[] = [
  {
    title: "Tổng quan",
    items: [
      { label: "Bảng điều khiển", href: "/account/admin", matchExact: true },
      { label: "Phân tích truy cập", href: "/account/admin/analytics" },
    ],
  },
  {
    title: "Bán hàng",
    items: [
      { label: "Đơn hàng", href: "/account/admin/orders" },
      { label: "Mua CV Pro", href: "/account/admin/cv-purchases" },
      { label: "Voucher", href: "/account/admin/vouchers" },
    ],
  },
  {
    title: "Khoá học",
    items: [
      { label: "Khoá học", href: "/account/admin/courses", matchExact: true },
      { label: "Thanh toán khoá học", href: "/account/admin/courses/payments" },
      { label: "Đăng ký lớp offline", href: "/account/admin/courses/applications" },
    ],
  },
  {
    title: "Thu lead",
    items: [
      { label: "Lead từ quiz", href: "/account/admin/leads" },
      { label: "Form đăng ký khoá (cũ)", href: "/account/admin/leads?tab=courses" },
      { label: "Newsletter", href: "/account/admin/leads?tab=newsletter" },
    ],
  },
  {
    title: "Người dùng",
    items: [
      { label: "Tài khoản", href: "/account/admin/users" },
      { label: "Bình luận", href: "/account/admin/comments" },
    ],
  },
  {
    title: "Nội dung",
    items: [
      { label: "Bài viết", href: "/account/admin/posts" },
      { label: "Case study", href: "/account/admin/case-studies" },
      { label: "Sản phẩm", href: "/account/admin/products" },
      { label: "Đánh giá sản phẩm", href: "/account/admin/product-testimonials" },
      { label: "Lời chứng thực", href: "/account/admin/testimonials" },
      { label: "Thương hiệu", href: "/account/admin/brands" },
      { label: "Timeline", href: "/account/admin/timeline" },
      { label: "Thư viện media", href: "/account/admin/media" },
      { label: "Cài đặt site", href: "/account/admin/settings" },
    ],
  },
];

export default function AdminSidebar() {
  const pathname = usePathname() || "";
  const searchParams = useSearchParams();
  const currentTab = searchParams?.get("tab") || "";
  const [open, setOpen] = useState(false);

  // Đổi trang thì gập menu (mobile).
  useEffect(() => { setOpen(false); }, [pathname, currentTab]);

  function isActive(item: NavItem) {
    const [itemPath, itemQuery] = item.href.split("?");
    if (item.matchExact) {
      // Exact match: pathname phải đúng + tab phải match (hoặc cả 2 không có tab)
      if (pathname !== itemPath) return false;
      const itemTab = new URLSearchParams(itemQuery || "").get("tab") || "";
      return itemTab === currentTab;
    }
    // Lead với tab param: chỉ active khi tab khớp
    if (itemQuery && itemQuery.includes("tab=")) {
      const itemTab = new URLSearchParams(itemQuery).get("tab");
      return pathname === itemPath && itemTab === currentTab;
    }
    // Leads page mặc định (không tab): chỉ active khi không có tab khác
    if (itemPath === "/account/admin/leads" && pathname === "/account/admin/leads") {
      return !currentTab;
    }
    // Default: startsWith
    return pathname === itemPath || pathname.startsWith(itemPath + "/");
  }

  const activeLabel = NAV.flatMap((sec) => sec.items).find((it) => isActive(it))?.label;

  return (
    <aside className="lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
      {/* Header */}
      <div className="px-3 mb-6 hidden lg:block">
        <div className="text-[0.62rem] uppercase tracking-[0.22em] font-bold mb-1" style={{ color: "#7da9ff" }}>Admin</div>
        <div className="text-[1.15rem] font-bold text-white leading-tight">Quản trị</div>
      </div>

      {/* Mobile: nút mở menu, hiện tên trang đang xem */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="admin-nav"
        className="lg:hidden w-full flex items-center justify-between gap-3 px-4 min-h-[44px] rounded-xl mb-2"
        style={{ background: "var(--st-04)", border: "1px solid var(--st-08)" }}
      >
        <span className="min-w-0 text-left">
          <span className="block text-[0.6rem] uppercase tracking-[0.18em] font-bold" style={{ color: "#7da9ff" }}>Quản trị</span>
          <span className="block text-[0.9rem] font-semibold text-white truncate">{activeLabel || "Chọn mục"}</span>
        </span>
        <span className="flex-shrink-0 transition-transform" style={{ color: "var(--st-70)", transform: open ? "rotate(180deg)" : undefined }}>
          <Icon name="chevron-down" size={18} />
        </span>
      </button>

      {/* Sections */}
      <nav id="admin-nav" aria-label="Menu quản trị" className={`space-y-7 ${open ? "block pt-3 pb-2" : "hidden"} lg:block`}>
        {NAV.map((sec, secIdx) => (
          <div key={sec.title}>
            {secIdx > 0 && <div className="mx-3 mb-5 h-px" style={{ background: "var(--st-06)" }} />}
            <div
              className="text-[0.62rem] uppercase tracking-[0.18em] font-semibold mb-2 px-3"
              style={{ color: "var(--st-40)" }}
            >
              {sec.title}
            </div>
            <ul className="space-y-0.5">
              {sec.items.map((it) => {
                const active = isActive(it);
                return (
                  <li key={it.href}>
                    <Link
                      href={it.href}
                      className="group relative flex items-center gap-2 pl-4 pr-3 py-2.5 lg:py-1.5 rounded-md text-[0.875rem] transition"
                      style={{
                        color: active ? "#ffffff" : "var(--st-70)",
                        background: active ? "rgba(122,169,255,0.10)" : "transparent",
                        fontWeight: active ? 600 : 500,
                      }}
                    >
                      {/* Active accent bar */}
                      <span
                        className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r"
                        style={{
                          background: active ? "linear-gradient(180deg, #4ad6ff, #7a3dff)" : "transparent",
                          transition: "background 0.15s",
                        }}
                      />
                      <span className="truncate">{it.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className={`mt-8 mx-3 pt-5 border-t ${open ? "block" : "hidden"} lg:block`} style={{ borderColor: "var(--st-06)" }}>
        <Link
          href="/"
          className="block text-[0.78rem] py-1.5 px-2 rounded hover:bg-white/5 transition"
          style={{ color: "var(--st-55)" }}
        >
          Về trang chính
        </Link>
      </div>
    </aside>
  );
}
