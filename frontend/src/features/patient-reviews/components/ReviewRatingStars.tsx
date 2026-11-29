import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** Điểm đánh giá: một icon sao (token rating) + "n/5" bằng chữ, nên không phụ thuộc màu. */
export function ReviewRatingStars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
      <Star aria-hidden className="size-4 fill-rating text-rating" />
      {rating}/5
    </span>
  );
}

/** Hàng 5 sao trang trí (aria-hidden): `filled` sao đặc, phần còn lại chỉ viền. `onDark` cho nền teal. Điểm bằng chữ luôn đi kèm bên cạnh. */
export function ReviewStarRow({
  filled,
  large = false,
  onDark = false,
}: {
  filled: number;
  large?: boolean;
  onDark?: boolean;
}) {
  const on = onDark
    ? "fill-amber-300 text-amber-300"
    : "fill-rating text-rating";
  const off = onDark ? "text-white/40" : "text-border";
  return (
    <span aria-hidden className="inline-flex gap-0.5">
      {Array.from({ length: 5 }, (_, index) => (
        <Star
          className={cn(large ? "size-6" : "size-5", index < filled ? on : off)}
          key={index}
        />
      ))}
    </span>
  );
}
