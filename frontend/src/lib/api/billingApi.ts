import { apiRequest } from "@/lib/api/client";
import { isApiError } from "@/lib/api/apiError";
import { PAYOS_IDEMPOTENCY_KEY_PREFIX } from "@/lib/api/payOsIdempotencyKeyPrefix";

/** Trạng thái hóa đơn của BE; `VOID` = đã hủy (lịch bị hủy), không trả được nữa. */
export type BillingInvoiceStatus = "OPEN" | "PAID" | "VOID";

/**
 * Trạng thái một khoản (dòng hóa đơn) suy ra từ BE: PENDING chưa trả; PAYMENT_PENDING đang có mã
 * thanh toán mở; PAID đã trả; VOID đã hủy; REFUND_PENDING chờ hoàn tiền thủ công; REFUNDED đã hoàn.
 */
export type InvoiceItemStatus =
  | "PENDING"
  | "PAYMENT_PENDING"
  | "PAID"
  | "VOID"
  | "REFUND_PENDING"
  | "REFUNDED";

/** Kênh tạo mã thanh toán: ONLINE (bệnh nhân qua PayOS), COUNTER_QR (lễ tân đưa QR cho khách). */
export type PaymentAttemptChannel = "ONLINE" | "COUNTER_QR";

/** Thông điệp chữ thường (chưa có mã MSG) khi hóa đơn/lịch không còn thanh toán được. */
export const INVOICE_NOT_PAYABLE_MESSAGE =
  "Lịch hẹn hoặc hóa đơn này đã hết hạn hoặc không còn thanh toán được.";

/**
 * BE từ chối thanh toán vì hóa đơn không còn mở (đã hủy/hết hạn giữ lịch, hoặc đã trả đủ):
 * `INVOICE_NOT_PAYABLE` khi tạo mã thanh toán, `SOURCE_NOT_BILLABLE` khi lịch không còn tính phí được.
 * Lớp riêng để màn thanh toán phân biệt với lỗi mạng/máy chủ và không gợi ý "Tạo mã mới".
 */
export class InvoiceNotPayableError extends Error {
  constructor(options?: { cause?: unknown }) {
    super(INVOICE_NOT_PAYABLE_MESSAGE, options);
    this.name = "InvoiceNotPayableError";
  }
}

function notPayableOr(codes: readonly string[]) {
  return (cause: unknown): never => {
    if (
      isApiError(cause) &&
      cause.errorCode !== undefined &&
      codes.includes(cause.errorCode)
    )
      throw new InvoiceNotPayableError({ cause });
    throw cause;
  };
}

export interface BillingInvoice {
  id: string;
  invoiceNumber: string;
  appointmentId: string | null;
  visitId: string | null;
  status: BillingInvoiceStatus;
  totalAmount: number;
  paidAmount: number;
  outstandingBalance: number;
  issuedAt: string;
  patientName?: string | null;
  patientCode?: string | null;
  doctorName?: string | null;
  scheduledStartTime?: string | null;
  scheduledEndTime?: string | null;
  items: Array<{
    id: string;
    lineNumber: number;
    serviceId: string | null;
    description: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    status: InvoiceItemStatus;
  }>;
}

export interface PayOsPaymentAttempt {
  id: string;
  invoiceId: string;
  channel: string;
  provider: string;
  amount: number;
  currency: string;
  status:
    | "PENDING"
    | "CONFIRMED"
    | "FAILED"
    | "CANCELLED"
    | "EXPIRED"
    | "RECONCILIATION_REQUIRED";
  checkoutUrl: string | null;
  /** VietQR payload from PayOS; render locally so payment data is not sent to a QR service. */
  qrCode: string | null;
  expiresAt: string | null;
  createdAt: string;
  confirmedAt: string | null;
  reconciliationReason: string | null;
  /** Thông tin chuyển khoản do PayOS trả khi tạo link; null với lần thanh toán cũ. */
  transferBankBin?: string | null;
  transferAccountNumber?: string | null;
  transferAccountName?: string | null;
  transferDescription?: string | null;
}

export interface BillingInvoicePage {
  page: number;
  size: number;
  hasMore: boolean;
  items: BillingInvoice[];
}

export interface ClinicalVisitOrderPaymentItems {
  visitId: string;
  payable: boolean;
  blockedReason: string | null;
  resumableAttempt: PayOsPaymentAttempt | null;
  resumableItemIds: string[];
  items: Array<{
    itemId: string;
    serviceOrderId: string;
    serviceName: string;
    serviceType: "IMAGING" | "LABORATORY";
    roundNumber: number;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    status: InvoiceItemStatus;
  }>;
}

export function getClinicalVisitOrderPaymentItems(
  visitId: string,
  signal?: AbortSignal,
): Promise<ClinicalVisitOrderPaymentItems> {
  return apiRequest<ClinicalVisitOrderPaymentItems>(
    `/api/v1/visits/${encodeURIComponent(visitId)}/clinical-order-payment-items`,
    { signal },
  );
}

export function recordClinicalVisitCounterPayment(
  visitId: string,
  itemIds: readonly string[],
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<PayOsPaymentAttempt> {
  return apiRequest<PayOsPaymentAttempt>(
    `/api/v1/visits/${encodeURIComponent(visitId)}/clinical-order-counter-payments`,
    {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ itemIds: [...itemIds], method: "CASH" }),
      signal,
    },
  );
}

export function createClinicalVisitCounterQrAttempt(
  visitId: string,
  itemIds: readonly string[],
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<PayOsPaymentAttempt> {
  return apiRequest<PayOsPaymentAttempt>(
    `/api/v1/visits/${encodeURIComponent(visitId)}/clinical-order-payment-attempts`,
    {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ itemIds: [...itemIds], channel: "COUNTER_QR" }),
      signal,
    },
  );
}

export function createAppointmentInvoice(
  appointmentId: string,
  signal?: AbortSignal,
): Promise<BillingInvoice> {
  return apiRequest<BillingInvoice>(
    `/api/v1/appointments/${encodeURIComponent(appointmentId)}/invoices`,
    { method: "POST", signal },
  )
    .catch(notPayableOr(["INVOICE_NOT_PAYABLE", "SOURCE_NOT_BILLABLE"]))
    .then((invoice) => {
      rememberAppointmentInvoice(appointmentId, invoice.id);
      return invoice;
    });
}

export function getBillingInvoice(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<BillingInvoice> {
  return apiRequest<BillingInvoice>(
    `/api/v1/invoices/${encodeURIComponent(invoiceId)}`,
    { signal },
  );
}

export function listMyBillingInvoices(
  page: number,
  size = 20,
  signal?: AbortSignal,
): Promise<BillingInvoicePage> {
  const params = new URLSearchParams({
    page: String(page),
    size: String(size),
  });
  return apiRequest<BillingInvoicePage>(`/api/v1/me/invoices?${params}`, {
    signal,
  });
}

/**
 * Mã thanh toán online (PayOS) cho các khoản đã chọn (hoặc toàn bộ khoản còn trả được nếu không
 * truyền `itemIds`).
 */
export function createPayOsAttempt(
  invoiceId: string,
  idempotencyKey: string,
  signal?: AbortSignal,
  itemIds?: readonly string[],
): Promise<PayOsPaymentAttempt> {
  const payload =
    itemIds && itemIds.length > 0
      ? { channel: "ONLINE", itemIds: [...itemIds] }
      : { channel: "ONLINE" };
  return apiRequest<PayOsPaymentAttempt>(
    `/api/v1/invoices/${encodeURIComponent(invoiceId)}/payment-attempts`,
    {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(payload),
      signal,
    },
  ).catch(notPayableOr(["INVOICE_NOT_PAYABLE"]));
}

/** Mã QR PayOS tại quầy cho các khoản đã chọn (lễ tân). Trạng thái đọc qua getPayOsAttempt. */
export function createCounterQrAttempt(
  invoiceId: string,
  itemIds: readonly string[],
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<PayOsPaymentAttempt> {
  return apiRequest<PayOsPaymentAttempt>(
    `/api/v1/invoices/${encodeURIComponent(invoiceId)}/payment-attempts`,
    {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ itemIds: [...itemIds], channel: "COUNTER_QR" }),
      signal,
    },
  );
}

export function getPayOsAttempt(
  attemptId: string,
  signal?: AbortSignal,
): Promise<PayOsPaymentAttempt> {
  return apiRequest<PayOsPaymentAttempt>(
    `/api/v1/payment-attempts/${encodeURIComponent(attemptId)}`,
    { signal },
  );
}

export async function getActiveInvoicePaymentAttempt(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<PayOsPaymentAttempt | null> {
  const result = await apiRequest<PayOsPaymentAttempt | undefined>(
    `/api/v1/invoices/${encodeURIComponent(invoiceId)}/active-payment-attempt`,
    { signal },
  );
  return result ?? null;
}

export function cancelCounterQrAttempt(
  attemptId: string,
): Promise<PayOsPaymentAttempt> {
  return apiRequest<PayOsPaymentAttempt>(
    `/api/v1/payment-attempts/${encodeURIComponent(attemptId)}/counter-qr-cancellation`,
    { method: "POST" },
  );
}

/** Lễ tân hủy link PayOS trực tuyến đang chờ của bệnh nhân để thu tại quầy (BE hỏi PayOS trước khi hủy). */
export function cancelOnlineAttemptForCounter(
  attemptId: string,
): Promise<PayOsPaymentAttempt> {
  return apiRequest<PayOsPaymentAttempt>(
    `/api/v1/payment-attempts/${encodeURIComponent(attemptId)}/online-cancellation`,
    { method: "POST" },
  );
}

export function reconcilePayOsAttempt(
  attemptId: string,
  signal?: AbortSignal,
): Promise<PayOsPaymentAttempt> {
  return apiRequest<PayOsPaymentAttempt>(
    `/api/v1/payment-attempts/${encodeURIComponent(attemptId)}/reconciliation`,
    { method: "POST", signal },
  );
}

const idempotencyStorageKey = (invoiceId: string) =>
  `${PAYOS_IDEMPOTENCY_KEY_PREFIX}${invoiceId}`;
const appointmentInvoiceStorageKey = (appointmentId: string) =>
  `otcms:payos:appointment-invoice:${appointmentId}`;

/** Ghi nhớ hóa đơn của lịch để xóa được khóa idempotency khi chỉ biết mã lịch. */
function rememberAppointmentInvoice(appointmentId: string, invoiceId: string) {
  try {
    window.sessionStorage.setItem(
      appointmentInvoiceStorageKey(appointmentId),
      invoiceId,
    );
  } catch {
    // sessionStorage không dùng được: bỏ qua, khóa cũ chỉ còn trong phiên.
  }
}

/** Xóa khóa idempotency PayOS của một hóa đơn (hóa đơn hết hạn/hủy, hoặc bắt đầu thanh toán mới). */
export function clearPayOsIdempotencyKey(invoiceId: string): void {
  try {
    window.sessionStorage.removeItem(idempotencyStorageKey(invoiceId));
  } catch {
    // Không có sessionStorage: không có gì để xóa.
  }
}

/**
 * Xóa khóa idempotency của hóa đơn thuộc một lịch (chỉ biết mã lịch, ví dụ khi giữ chỗ bị hủy) để
 * lần thanh toán sau không dính attempt cũ. An toàn khi chưa từng tạo hóa đơn cho lịch này.
 */
export function clearPayOsIdempotencyKeyForAppointment(
  appointmentId: string,
): void {
  try {
    const storageKey = appointmentInvoiceStorageKey(appointmentId);
    const invoiceId = window.sessionStorage.getItem(storageKey);
    if (invoiceId) clearPayOsIdempotencyKey(invoiceId);
    window.sessionStorage.removeItem(storageKey);
  } catch {
    // Không có sessionStorage: không có gì để xóa.
  }
}

export function payOsIdempotencyKey(invoiceId: string, renew = false): string {
  const storageKey = idempotencyStorageKey(invoiceId);
  try {
    if (!renew) {
      const existing = window.sessionStorage.getItem(storageKey);
      if (existing) return existing;
    }
    const key = window.crypto.randomUUID();
    window.sessionStorage.setItem(storageKey, key);
    return key;
  } catch {
    return window.crypto.randomUUID();
  }
}

export function createClinicalRoundInvoice(
  roundId: string,
): Promise<BillingInvoice> {
  return apiRequest<BillingInvoice>(
    `/api/v1/clinical-ordering-rounds/${encodeURIComponent(roundId)}/invoices`,
    { method: "POST" },
  );
}
/**
 * Thu tiền mặt tại quầy cho các khoản đã chọn của một hóa đơn. Số tiền do BE tính (tổng các khoản).
 * Khoản không còn trả được → 409 MSG-49.
 */
export function recordCounterPayment(
  invoiceId: string,
  itemIds: readonly string[],
  idempotencyKey: string,
) {
  return apiRequest<PayOsPaymentAttempt>(
    `/api/v1/invoices/${encodeURIComponent(invoiceId)}/counter-payments`,
    {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ itemIds: [...itemIds], method: "CASH" }),
    },
  );
}
