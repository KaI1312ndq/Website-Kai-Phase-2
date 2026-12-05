import Icon from "@/components/icons/Icon";

/** Hiển thị rating dạng 5 ngôi sao SVG (thay cho ký tự ★). */
export default function StarRating({
  value,
  size = 16,
  color = "#ffd479",
  emptyColor = "var(--st-20)",
  showEmpty = true,
}: {
  value: number;
  size?: number;
  color?: string;
  emptyColor?: string;
  showEmpty?: boolean;
}) {
  const filled = Math.max(0, Math.min(5, Math.round(value)));
  const total = showEmpty ? 5 : filled;
  return (
    <span className="inline-flex items-center gap-0.5 align-middle" role="img" aria-label={`${value.toFixed(1).replace(/\.0$/, "")} trên 5 sao`}>
      {Array.from({ length: total }, (_, i) => (
        <Icon key={i} name="star" size={size} filled color={i < filled ? color : emptyColor} strokeWidth={1.5} />
      ))}
    </span>
  );
}
