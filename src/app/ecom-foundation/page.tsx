import EcomFoundationClient from "./EcomFoundationClient";
import { getEcomFoundationData } from "@/lib/courses/ecom-foundation";

// Giá, lịch, số chỗ, giáo trình, FAQ đọc từ DB (courses + class_runs + sections/lessons). Admin sửa -> revalidatePath.
export const revalidate = 300;

export default async function EcomFoundationPage() {
  const data = await getEcomFoundationData();
  return <EcomFoundationClient data={data} />;
}
