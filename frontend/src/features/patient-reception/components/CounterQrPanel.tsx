"use client";

import { PayOsQrPanel } from "@/components/billing/PayOsQrPanel";
import type { PayOsPaymentAttempt } from "@/lib/api/billingApi";

/**
 * Mã QR PayOS đưa cho khách tại quầy (kênh COUNTER_QR). BE quyết định trạng thái: màn chỉ đọc lại
 * và báo. Khi CONFIRMED gọi `onConfirmed` với mã lần thanh toán (để mở biên lai).
 */
export function CounterQrPanel({
  attempt,
  onConfirmed,
  onAttemptChange,
}: {
  attempt: PayOsPaymentAttempt;
  onConfirmed: (paymentId: string) => void;
  onAttemptChange?: (attempt: PayOsPaymentAttempt) => void;
}) {
  return (
    <PayOsQrPanel
      attempt={attempt}
      onConfirmed={onConfirmed}
      onAttemptChange={onAttemptChange}
    />
  );
}
