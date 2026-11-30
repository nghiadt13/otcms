import type { InvoiceItemStatus } from "@/lib/api/billingApi";

// Nhãn tiếng Việt dùng chung cho khoản thu và giao dịch (Q10: PayOS là "Trực tuyến", không còn VNPAY).

export const INVOICE_ITEM_STATUS_LABELS: Record<InvoiceItemStatus, string> = {
  PENDING: "Chờ thanh toán",
  PAYMENT_PENDING: "Đang thanh toán",
  PAID: "Đã thanh toán",
  VOID: "Đã hủy",
  REFUND_PENDING: "Chờ hoàn tiền",
  REFUNDED: "Đã hoàn tiền",
};

const PAYMENT_CHANNEL_LABELS: Record<string, string> = {
  COUNTER: "Tiền mặt tại quầy",
  COUNTER_QR: "QR tại quầy",
  ONLINE: "Trực tuyến (PayOS)",
};

export function paymentChannelLabel(channel: string): string {
  return PAYMENT_CHANNEL_LABELS[channel] ?? channel;
}

const INVOICE_SOURCE_LABELS: Record<string, string> = {
  APPOINTMENT: "Phí khám",
  CLINICAL_ROUND: "Chỉ định cận lâm sàng",
  VISIT: "Phí khám",
};

export function invoiceSourceLabel(
  sourceType: string | null | undefined,
): string {
  if (!sourceType) return "Loại hóa đơn chưa xác định";
  return INVOICE_SOURCE_LABELS[sourceType] ?? sourceType;
}
