import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getResource } from "@/lib/cms/resources";
import { isUuid } from "@/lib/queries";
import ResourceForm from "@/components/admin/ui/ResourceForm";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ resource: string; id: string }> }): Promise<Metadata> {
  const { resource, id } = await params;
  const cfg = getResource(resource);
  const action = id === "new" ? "Tạo" : "Sửa";
  return { title: cfg ? `${action} ${cfg.singular} - Admin` : "Admin", robots: { index: false, follow: false } };
}

export default async function AdminResourceEditPage({ params }: { params: Promise<{ resource: string; id: string }> }) {
  const { resource, id } = await params;
  const cfg = getResource(resource);
  if (!cfg || cfg.singleton) notFound();
  if (id !== "new" && !isUuid(id)) notFound();
  return <ResourceForm key={id} resource={cfg.key} id={id} />;
}
