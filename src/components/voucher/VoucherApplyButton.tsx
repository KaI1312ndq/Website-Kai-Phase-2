"use client";
import { useRouter } from "next/navigation";
import Icon from "@/components/icons/Icon";
import { useCart, type CartItem } from "@/components/cart/CartContext";

export default function VoucherApplyButton({
  code,
  product,
}: {
  code: string;
  product?: CartItem;
}) {
  const { add } = useCart();
  const router = useRouter();

  function handleClick() {
    if (product) add(product);
    router.push(`/checkout?voucher=${encodeURIComponent(code)}`);
  }

  return (
    <button
      onClick={handleClick}
      className="inline-flex items-center gap-1.5 min-h-[36px] text-[0.78rem] font-bold px-3 py-1.5 rounded-lg flex-shrink-0"
      style={{ background: "rgba(20,110,245,0.18)", border: "1px solid rgba(20,110,245,0.4)", color: "#7da9ff" }}
    >
      Dùng ngay <Icon name="arrow-right" size={14} />
    </button>
  );
}
