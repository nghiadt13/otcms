"use client";

import { StatusBadge, type StatusTone } from "@/components/admin/StatusBadge";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  hasOpenRefundDispute,
  refundMethodOf,
  type RefundDisputeResolution,
  type RefundItem,
  type RefundMethod,
  type RefundReceiptStatus,
} from "@/lib/api/refundsApi";
import { formatDate, formatDateTime } from "@/lib/format/formatDate";

// Cách nhận tiền hoàn (tại quầy / chuyển khoản) và phản hồi của bệnh nhân, dùng chung cho màn
// Chờ hoàn tiền và tab Hoàn tiền của Lịch sử thanh toán.

export const REFUND_METHOD_LABELS: Record<RefundMethod, string> = {
  COUNTER: "Nhận tại phòng khám",
  BANK_TRANSFER: "Nhận bằng chuyển khoản",
};

const METHOD_TONE: Record<RefundMethod, StatusTone> = {
  COUNTER: "neutral",
  BANK_TRANSFER: "info",
};

const RECEIPT_TEXT: Record<RefundReceiptStatus | "WAITING", string> = {
  RECEIVED: "Đã nhận",
  NOT_RECEIVED: "Chưa nhận",
  WAITING: "Chờ phản hồi",
};

const RECEIPT_TONE: Record<RefundReceiptStatus | "WAITING", StatusTone> = {
  RECEIVED: "success",
  NOT_RECEIVED: "warning",
  WAITING: "neutral",
};

/** "****6789": danh sách chỉ hiện 4 số cuối; số đầy đủ chỉ trong hộp thoại chuyển khoản. */
export const maskAccountNumber = (value: string | null): string =>
  value ? `****${value.slice(-4)}` : "—";

export function RefundMethodBadge({ item }: { item: RefundItem }) {
  const method = refundMethodOf(item);
  return (
    <StatusBadge tone={METHOD_TONE[method]}>
      {REFUND_METHOD_LABELS[method]}
    </StatusBadge>
  );
}

/** Dòng phụ dưới badge: ngày hẹn nhận (tại quầy) hoặc ngân hàng + số tài khoản đã che. */
export function RefundMethodDetail({ item }: { item: RefundItem }) {
  const method = refundMethodOf(item);
  const text =
    method === "BANK_TRANSFER"
      ? `${item.bankShortName ?? "Ngân hàng"} · ${maskAccountNumber(item.bankAccountNumber)}`
      : item.pickupDate
        ? `Hẹn nhận ${formatDate(item.pickupDate)}`
        : null;
  return text ? (
    <p className="mt-1 text-xs text-muted-foreground tabular-nums">{text}</p>
  ) : null;
}

/**
 * Phản hồi của bệnh nhân (đã nhận/chưa nhận) cho khoản có chọn cách nhận, cả tại quầy lẫn chuyển khoản.
 * Khoản cũ chưa có cách nhận thì bệnh nhân không được hỏi.
 */
export function RefundReceiptBadge({ item }: { item: RefundItem }) {
  if (!item.method) return <>—</>;
  const key = item.receiptStatus ?? "WAITING";
  return (
    <>
      <StatusBadge tone={RECEIPT_TONE[key]}>{RECEIPT_TEXT[key]}</StatusBadge>
      <RefundDisputeStatus item={item} />
    </>
  );
}

const DISPUTE_RESOLUTION_TEXT: Record<RefundDisputeResolution, string> = {
  VERIFIED_SENT: "Đã kiểm tra: tiền đã gửi",
  RETRANSFERRED: "Đã chuyển lại, chờ bệnh nhân xác nhận",
};

/** Dòng phụ dưới badge phản hồi: báo chưa nhận đang chờ admin xử lý, hoặc kết quả admin đã ghi. */
export function RefundDisputeStatus({ item }: { item: RefundItem }) {
  if (hasOpenRefundDispute(item)) {
    return (
      <p className="mt-1 text-xs font-medium text-warning">Chờ admin xử lý</p>
    );
  }
  if (!item.disputeResolution) return null;
  return (
    <p className="mt-1 text-xs text-muted-foreground">
      {DISPUTE_RESOLUTION_TEXT[item.disputeResolution]}
      {item.disputeResolvedAt
        ? ` (${formatDateTime(item.disputeResolvedAt)})`
        : ""}
      {item.disputeNote ? `: ${item.disputeNote}` : ""}
    </p>
  );
}

export function RefundMethodFilter({
  id,
  value,
  onChange,
}: {
  id: string;
  value: RefundMethod | undefined;
  onChange: (next: RefundMethod | undefined) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Cách nhận tiền</Label>
      <NativeSelect
        id={id}
        className="w-full sm:w-64"
        value={value ?? ""}
        onChange={(event) =>
          onChange(
            (event.target.value || undefined) as RefundMethod | undefined,
          )
        }
      >
        <NativeSelectOption value="">Tất cả</NativeSelectOption>
        <NativeSelectOption value="COUNTER">
          {REFUND_METHOD_LABELS.COUNTER}
        </NativeSelectOption>
        <NativeSelectOption value="BANK_TRANSFER">
          {REFUND_METHOD_LABELS.BANK_TRANSFER}
        </NativeSelectOption>
      </NativeSelect>
    </div>
  );
}
