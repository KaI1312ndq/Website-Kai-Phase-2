import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getResource } from "@/lib/cms/resources";
import ResourceTable from "@/components/admin/ui/ResourceTable";
import ResourceForm from "@/components/admin/ui/ResourceForm";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ resource: string }> }): Promise<Metadata> {
  const cfg = getResource((await params).resource);
  return { title: cfg ? `${cfg.label} - Admin` : "Admin", robots: { index: false, follow: false } };
}

export default async function AdminResourcePage({ params }: { params: Promise<{ resource: string }> }) {
  const cfg = getResource((await params).resource);
  if (!cfg) notFound();
  if (cfg.singleton) return <ResourceForm resource={cfg.key} />;
  return (
    <Suspense fallback={<div className="adm-skeleton" style={{ height: 400 }} />}>
      <ResourceTable resource={cfg.key} />
    </Suspense>
  );
}
