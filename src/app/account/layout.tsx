import type { Metadata } from "next";

// Khu tài khoản: không cho Google lập chỉ mục.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return children;
}
