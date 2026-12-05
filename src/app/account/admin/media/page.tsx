import type { Metadata } from "next";
import { AdminHeader } from "@/components/admin/ui/primitives";
import { MediaGrid } from "@/components/admin/ui/media";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Thư viện media - Admin", robots: { index: false, follow: false } };

export default function AdminMediaPage() {
  return (
    <div>
      <AdminHeader title="Thư viện media" description="Ảnh và file công khai trong bucket media. Bấm vào file để xem chi tiết, chép URL hoặc xoá." />
      <MediaGrid folder="uploads" />
    </div>
  );
}
