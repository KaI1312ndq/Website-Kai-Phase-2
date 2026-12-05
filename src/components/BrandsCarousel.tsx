"use client";
import { useEffect, useRef } from "react";
import { DEFAULT_BRANDS, distributeToRows, type BrandEntry } from "@/lib/brand-data";

export type CmsBrand = {
  _id: string;
  name: string;
  logoUrl?: string | null;
  url?: string | null;
};

type DisplayBrand = {
  name: string;
  /** src dùng ngay (data URL hoặc URL storage) */
  img?: string;
  url?: string;
};

function CarouselRow({ items, reverse = false }: { items: DisplayBrand[]; reverse?: boolean }) {
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    // Tôn trọng người dùng tắt chuyển động
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let pos = reverse ? -el.scrollWidth / 2 : 0;
    const speed = reverse ? 0.4 : -0.4;

    function step() {
      pos += speed;
      const half = el!.scrollWidth / 2;
      if (!reverse && pos <= -half) pos = 0;
      if (reverse && pos >= 0) pos = -half;
      el!.style.transform = `translate3d(${pos}px,0,0)`;
      raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [reverse, items]);

  const doubled = [...items, ...items];

  return (
    <div className="overflow-hidden w-full" style={{ maskImage: "linear-gradient(to right, transparent, black 10%, black 90%, transparent)" }}>
      <div ref={track} className="flex gap-6 w-max" style={{ willChange: "transform" }}>
        {doubled.map((brand, i) => (
          <div
            key={i}
            aria-hidden={i >= items.length ? true : undefined}
            className="flex items-center justify-center px-6 py-3 rounded-xl flex-shrink-0"
            style={{
              background: "var(--st-04)",
              border: "1px solid var(--st-10)",
              minWidth: "120px",
              height: "56px",
              backdropFilter: "blur(10px)",
            }}
          >
            <span className="font-bold text-[0.92rem] whitespace-nowrap grad-text tracking-tight">{brand.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function fallbackToDisplay(b: BrandEntry): DisplayBrand {
  return { name: b.name, img: b.logoBase64 };
}

const FALLBACK_LOGOS = new Map(DEFAULT_BRANDS.filter((b) => b.logoBase64).map((b) => [b.name.toLowerCase(), b.logoBase64!]));

function cmsToDisplay(b: CmsBrand): DisplayBrand {
  // Brand chưa upload logo thì dùng logo mặc định (nếu có) theo tên
  const img = b.logoUrl || FALLBACK_LOGOS.get(b.name.toLowerCase());
  return { name: b.name, img, url: b.url || undefined };
}

export default function BrandsCarousel({ brands }: { brands?: CmsBrand[] } = {}) {
  const items: DisplayBrand[] =
    brands && brands.length > 0
      ? brands.map(cmsToDisplay)
      : DEFAULT_BRANDS.map(fallbackToDisplay);

  const rows = distributeToRows(items, 5);

  return (
    <div className="border-y" style={{ borderColor: "var(--line)" }}>
      <div className="max-w-[1280px] mx-auto px-6 md:px-12 py-10">
        <p className="text-center text-[0.7rem] font-semibold uppercase tracking-[0.18em] mb-8" style={{ color: "var(--ink-mute)" }}>Đã làm việc cùng</p>
      </div>
      <div className="flex flex-col gap-4 pb-10">
        {rows.map((rowItems, i) => (
          <CarouselRow key={i} items={rowItems} reverse={i % 2 === 1} />
        ))}
      </div>
    </div>
  );
}
