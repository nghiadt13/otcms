import { Button } from "@/components/ui/button";

/**
 * Lỗi tải của một khối: câu nói rõ chuyện gì và nút "Thử lại". `role="alert"` để trình đọc
 * màn hình báo ngay.
 */
export function PaymentErrorBlock({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
      <p className="text-base text-destructive" role="alert">
        {message}
      </p>
      <Button
        className="h-11 px-5 text-base"
        onClick={onRetry}
        type="button"
        variant="outline"
      >
        Thử lại
      </Button>
    </div>
  );
}
