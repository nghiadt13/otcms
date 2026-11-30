import { cn } from "@/lib/utils";

// Bộ đếm ký tự cho ô văn bản có giới hạn (khớp BE). Chỉ hiện khi gần đầy để form không rối.
export function CharacterLimitHint({
  value,
  max,
}: {
  value: string;
  max: number;
}) {
  if (value.length < max * 0.9) return null;
  return (
    <p
      aria-live="polite"
      className={cn(
        "text-right text-xs",
        value.length >= max ? "text-destructive" : "text-muted-foreground",
      )}
    >
      {value.length}/{max} ký tự
    </p>
  );
}
