"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PortalPagination } from "@/components/patient/PortalPagination";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { formatDateTime } from "@/lib/format/formatDate";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";
import { usePaymentRecordList } from "@/hooks/usePaymentRecordList";
import { paymentChannelLabel } from "@/lib/domain/billingLabels";
import { PaymentErrorBlock } from "./PaymentErrorBlock";
import {
  LIST_FRAME_CLASS,
  LIST_LINK_CLASS,
} from "./patientBillingPresentation";

/**
 * Các giao dịch đã thanh toán thành công của một người khám (GET /api/v1/payments). Mỗi dòng mở
 * phiếu thu. Khoảng ngày và người khám lấy từ URL; khoảng sai do màn cha chặn trước.
 */
export function PaymentHistoryList({
  from,
  to,
  patientId,
}: {
  from?: string;
  to?: string;
  patientId?: string;
}) {
  const history = usePaymentRecordList({ from, to, patientId, pageSize: 5 });

  if (history.error)
    return (
      <PaymentErrorBlock message={history.error} onRetry={history.reload} />
    );
  if (history.loading)
    return (
      <div aria-busy="true" className={LIST_FRAME_CLASS} role="status">
        <span className="sr-only">Đang tải lịch sử thanh toán</span>
        {[0, 1, 2].map((row) => (
          <div
            className="flex items-center justify-between gap-4 px-4 py-3.5"
            key={row}
          >
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-48" />
            </div>
            <Skeleton className="h-5 w-24 shrink-0" />
          </div>
        ))}
      </div>
    );
  if (history.items.length === 0)
    return (
      <p className="text-base text-muted-foreground">
        Chưa có khoản thanh toán nào trong khoảng đã chọn.
      </p>
    );

  return (
    <div className="space-y-4">
      <ul className={LIST_FRAME_CLASS}>
        {history.items.map((payment) => (
          <li key={payment.id}>
            <Link
              className={LIST_LINK_CLASS}
              href={PATIENT_ROUTES.paymentDetail(payment.id)}
            >
              <span className="min-w-0 space-y-1">
                <span className="block font-medium tabular-nums">
                  {payment.invoiceNumber}
                </span>
                <span className="block text-sm text-muted-foreground">
                  {formatDateTime(payment.confirmedAt)} ·{" "}
                  {paymentChannelLabel(payment.channel)}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2 tabular-nums">
                {formatCurrencyVnd(payment.amount)}
                <ChevronRight aria-hidden className="size-5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <PortalPagination
        label="Phân trang lịch sử thanh toán"
        onPageChange={history.setPage}
        page={history.page}
        totalPages={history.totalPages}
      />
    </div>
  );
}
