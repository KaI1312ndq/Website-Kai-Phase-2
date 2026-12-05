import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PaymentWait from "@/components/courses/PaymentWait";

export const metadata: Metadata = {
  title: "Thanh toán khoá học",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function PaymentWaitPage({ params, searchParams }: {
  params: Promise<{ slug: string; orderCode: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { slug, orderCode } = await params;
  const sp = await searchParams;
  return (
    <>
      <Navbar />
      <main className="relative max-w-[880px] mx-auto px-6 md:px-10 pt-28 pb-20 md:pt-32">
        <PaymentWait slug={slug} orderCode={orderCode} returnStatus={sp.status || ""} />
      </main>
      <Footer />
    </>
  );
}
