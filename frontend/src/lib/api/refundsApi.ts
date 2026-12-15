import { apiRequest } from "@/lib/api/client";
import type { PageResponse } from "@/lib/api/pagination";
import { toQueryString } from "@/lib/api/pagination";

// Hoàn tiền thủ công (admin/owner): khoản REFUND_PENDING chờ xác nhận, REFUNDED đã hoàn.
// Không gọi API hoàn tiền của PayOS; xác nhận chỉ ghi nhận sau khi phòng khám đã trả tiền ngoài hệ thống.

export type RefundStatus = "REFUND_PENDING" | "REFUNDED";

/** Tab của màn hình: PENDING = chờ hoàn, REFUNDED = đã hoàn. */
export type RefundTab = "PENDING" | "REFUNDED";

/** Cách bệnh nhân nhận tiền hoàn. */
export type RefundMethod = "COUNTER" | "BANK_TRANSFER";

/** Phản hồi của bệnh nhân sau khi phòng khám báo đã chuyển khoản. */
export type RefundReceiptStatus = "RECEIVED" | "NOT_RECEIVED";

export type RefundItem = {
  itemId: string;
  invoiceId: string;
  invoiceNumber: string;
  patientId: string;
  patientName: string;
  description: string;
  amount: number;
  status: RefundStatus;
  reason: string | null;
  refundedAt: string | null;
  refundedByAccountId: string | null;
  /** Lễ tân đã gửi yêu cầu cho admin duyệt (null = chưa gửi). */
  requestedAt: string | null;
  requestedByAccountId: string | null;
  requestNote: string | null;
  /** Ghi chú admin nhập khi xác nhận đã hoàn tiền (null nếu để trống hoặc chưa hoàn). */
  refundNote: string | null;
  /** null = khoản cũ hoặc nhận tại quầy (BE coi như COUNTER). */
  method: RefundMethod | null;
  /** YYYY-MM-DD bệnh nhân hẹn đến quầy nhận tiền (COUNTER). */
  pickupDate: string | null;
  bankBin: string | null;
  bankShortName: string | null;
  bankAccountNumber: string | null;
  bankAccountName: string | null;
  receiptStatus: RefundReceiptStatus | null;
  receiptAt: string | null;
  /** Admin đã trả lời báo "chưa nhận được"; null = chưa trả lời (khoản NOT_RECEIVED đang chờ xử lý). */
  disputeResolution: RefundDisputeResolution | null;
  disputeResolvedAt: string | null;
  disputeNote: string | null;
  /** Thời điểm bệnh nhân hoặc lễ tân mở yêu cầu hoàn tiền. */
  refundRequestedAt?: string | null;
};

/** VERIFIED_SENT: đã kiểm tra tiền đã gửi. RETRANSFERRED: đã chuyển lại (chỉ chuyển khoản). */
export type RefundDisputeResolution = "VERIFIED_SENT" | "RETRANSFERRED";

/** Bệnh nhân báo chưa nhận được tiền và chưa có admin nào trả lời. */
export const hasOpenRefundDispute = (
  item: Pick<RefundItem, "receiptStatus" | "disputeResolution">,
): boolean => item.receiptStatus === "NOT_RECEIVED" && !item.disputeResolution;

/** Cách nhận của một khoản; khoản cũ không ghi cách nhận được tính là nhận tại quầy. */
export const refundMethodOf = (
  item: Pick<RefundItem, "method">,
): RefundMethod => item.method ?? "COUNTER";

export function listRefunds(
  query: {
    status: RefundTab;
    /** Bỏ trống = mọi cách nhận. */
    method?: RefundMethod;
    /** YYYY-MM-DD: chỉ các khoản bệnh nhân hẹn đến quầy nhận vào ngày này. */
    pickupDate?: string;
    page?: number;
    size?: number;
  },
  signal?: AbortSignal,
): Promise<PageResponse<RefundItem>> {
  return apiRequest<PageResponse<RefundItem>>(
    `/api/v1/admin/refunds${toQueryString({
      status: query.status,
      method: query.method,
      pickupDate: query.pickupDate,
      page: query.page ?? 0,
      size: query.size ?? 20,
    })}`,
    { signal },
  );
}

/** Lễ tân gửi yêu cầu để admin duyệt hoàn tiền một khoản REFUND_PENDING. Ghi audit ở BE. */
export function requestRefundApproval(itemId: string, note?: string) {
  const trimmed = note?.trim();
  return apiRequest<RefundItem>(
    `/api/v1/invoice-items/${encodeURIComponent(itemId)}/refund-request`,
    {
      method: "POST",
      body: JSON.stringify({ note: trimmed ? trimmed : null }),
    },
  );
}

/**
 * Lễ tân đưa tiền hoàn tại quầy (khoản bệnh nhân chọn "Nhận tại phòng khám"). Ghi chú bắt buộc: cách xác minh
 * người nhận. BE ghi lễ tân là người đã hoàn, ghi audit và hỏi bệnh nhân xác nhận đã nhận tiền.
 */
export function handOverCounterRefund(itemId: string, note: string) {
  return apiRequest<RefundItem>(
    `/api/v1/invoice-items/${encodeURIComponent(itemId)}/counter-refund-handover`,
    { method: "POST", body: JSON.stringify({ note: note.trim() }) },
  );
}

/** Admin từ chối yêu cầu hoàn tiền (bắt buộc có lý do). Ghi audit ở BE. */
export function rejectRefundRequest(itemId: string, reason: string) {
  return apiRequest<RefundItem>(
    `/api/v1/invoice-items/${encodeURIComponent(itemId)}/refund-rejection`,
    { method: "POST", body: JSON.stringify({ reason: reason.trim() }) },
  );
}

/**
 * Admin trả lời báo "chưa nhận được tiền hoàn" sau khi kiểm tra (ghi chú bắt buộc: sao kê, mã giao dịch...).
 * VERIFIED_SENT giữ nguyên phản hồi của bệnh nhân; RETRANSFERRED xóa phản hồi để bệnh nhân xác nhận lại.
 */
export function resolveRefundDispute(
  itemId: string,
  resolution: RefundDisputeResolution,
  note: string,
) {
  return apiRequest<RefundItem>(
    `/api/v1/invoice-items/${encodeURIComponent(itemId)}/refund-dispute-resolution`,
    {
      method: "POST",
      body: JSON.stringify({ resolution, note: note.trim() }),
    },
  );
}

/** Admin duyệt: xác nhận đã hoàn tiền cho một khoản REFUND_PENDING. Ghi audit ở BE. */
export function confirmRefund(itemId: string, note?: string) {
  const trimmed = note?.trim();
  return apiRequest<RefundItem>(
    `/api/v1/invoice-items/${encodeURIComponent(itemId)}/refund-confirmation`,
    {
      method: "POST",
      body: JSON.stringify({ note: trimmed ? trimmed : null }),
    },
  );
}
