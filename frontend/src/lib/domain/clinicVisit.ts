import type { StatusTone } from "@/components/admin/StatusBadge";

// Enum, nhãn và tone (cho StatusBadge) dùng chung giữa lịch hẹn, lễ tân, lượt khám,
// thanh toán và admin, để các khu hiển thị cùng một chữ cho cùng một trạng thái.
// Mã giữ nguyên theo hợp đồng API (UPPER_SNAKE). Chỉ thêm giá trị, không đổi tên giá
// trị đã có: plan lễ tân cũng dùng file này.

/**
 * `AWAITING_PAYMENT` / `PAYMENT_EXPIRED` là trạng thái kỹ thuật của lịch tự đặt có phí: chỉ sống ở
 * bước thanh toán của wizard đặt lịch và bị ẩn khỏi mọi danh sách (BE lọc). Có mặt trong kiểu để
 * các bảng nhãn không vỡ nếu BE lỡ trả ra.
 */
export type AppointmentStatus =
  | "BOOKED"
  | "AWAITING_PAYMENT"
  | "PAYMENT_EXPIRED"
  | "CHECKED_IN"
  | "CANCELLED"
  | "NO_SHOW";
export type VisitStatus =
  | "WAITING_FOR_EXAMINATION"
  | "IN_EXAMINATION"
  | "AWAITING_CONCLUSION"
  | "COMPLETED"
  | "INCOMPLETE"
  | "CANCELLED_LEFT";
export type VisitType = "FIRST_VISIT" | "FOLLOW_UP";
export type QueueType = "EXAMINATION" | "SERVICE" | "RESULT_REVIEW";
export type QueueEntryStatus =
  "WAITING" | "BEING_SERVED" | "DONE" | "ABSENT" | "CLOSED";
export type ServiceOrderStatus =
  "PENDING_PAYMENT" | "PAID" | "RESULTS_AVAILABLE" | "CANCELLED";
export type ExamFeeStatus =
  "PAID" | "PENDING_PAYMENT" | "NOT_REQUIRED" | "REFUND_PENDING" | "REFUNDED";
/** R3 ERD: Cash, VNPay. Thu bằng QR tại quầy cũng là VNPAY. */
export type PaymentMethod = "CASH" | "VNPAY";
export type PaymentStatus = "SUCCESS" | "PENDING" | "FAILED";

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  BOOKED: "Đã đặt",
  AWAITING_PAYMENT: "Chờ thanh toán",
  PAYMENT_EXPIRED: "Hết hạn giữ chỗ",
  CHECKED_IN: "Đã tiếp nhận",
  CANCELLED: "Đã hủy",
  NO_SHOW: "Không đến",
};
export const APPOINTMENT_STATUS_TONE: Record<AppointmentStatus, StatusTone> = {
  BOOKED: "info",
  AWAITING_PAYMENT: "warning",
  PAYMENT_EXPIRED: "neutral",
  CHECKED_IN: "success",
  CANCELLED: "neutral",
  NO_SHOW: "warning",
};

export const VISIT_STATUS_LABELS: Record<VisitStatus, string> = {
  WAITING_FOR_EXAMINATION: "Chờ khám",
  IN_EXAMINATION: "Đang khám",
  AWAITING_CONCLUSION: "Chờ kết luận",
  COMPLETED: "Đã hoàn tất",
  INCOMPLETE: "Chưa hoàn tất",
  CANCELLED_LEFT: "Đã rời đi",
};
export const VISIT_STATUS_TONE: Record<VisitStatus, StatusTone> = {
  WAITING_FOR_EXAMINATION: "info",
  IN_EXAMINATION: "success",
  AWAITING_CONCLUSION: "info",
  COMPLETED: "success",
  INCOMPLETE: "warning",
  CANCELLED_LEFT: "neutral",
};

/** Nhãn loại lượt khám. Không có tone: loại không phải trạng thái. */
export const VISIT_TYPE_LABELS: Record<VisitType, string> = {
  FIRST_VISIT: "Khám lần đầu",
  FOLLOW_UP: "Tái khám",
};

/** Nhãn loại hàng đợi. Không có tone: loại không phải trạng thái. */
export const QUEUE_TYPE_LABELS: Record<QueueType, string> = {
  EXAMINATION: "Khám bệnh",
  SERVICE: "Dịch vụ",
  RESULT_REVIEW: "Trả kết quả",
};

export const QUEUE_STATUS_LABELS: Record<QueueEntryStatus, string> = {
  WAITING: "Đang chờ",
  BEING_SERVED: "Đang phục vụ",
  DONE: "Xong",
  ABSENT: "Vắng mặt",
  CLOSED: "Đã đóng",
};
export const QUEUE_STATUS_TONE: Record<QueueEntryStatus, StatusTone> = {
  WAITING: "info",
  BEING_SERVED: "success",
  DONE: "neutral",
  ABSENT: "warning",
  CLOSED: "neutral",
};

export const SERVICE_ORDER_STATUS_LABELS: Record<ServiceOrderStatus, string> = {
  PENDING_PAYMENT: "Chờ thanh toán",
  PAID: "Đã thanh toán",
  RESULTS_AVAILABLE: "Đã có kết quả",
  CANCELLED: "Đã hủy",
};
export const SERVICE_ORDER_STATUS_TONE: Record<ServiceOrderStatus, StatusTone> =
  {
    PENDING_PAYMENT: "warning",
    PAID: "info",
    RESULTS_AVAILABLE: "success",
    CANCELLED: "neutral",
  };

export const EXAM_FEE_STATUS_LABELS: Record<ExamFeeStatus, string> = {
  PAID: "Đã thanh toán",
  PENDING_PAYMENT: "Chưa thanh toán",
  NOT_REQUIRED: "Không thu",
  REFUND_PENDING: "Chờ hoàn tiền",
  REFUNDED: "Đã hoàn tiền",
};
export const EXAM_FEE_STATUS_TONE: Record<ExamFeeStatus, StatusTone> = {
  PAID: "success",
  PENDING_PAYMENT: "warning",
  NOT_REQUIRED: "neutral",
  REFUND_PENDING: "warning",
  REFUNDED: "info",
};

export function resolveExamFeeDisplay(
  examFeePaid: boolean | null,
  examFeeStatus?: string | null,
  unpaidLabel = "Còn dư nợ",
): { label: string; tone: StatusTone } {
  if (examFeeStatus === "REFUNDED") {
    return {
      label: EXAM_FEE_STATUS_LABELS.REFUNDED,
      tone: EXAM_FEE_STATUS_TONE.REFUNDED,
    };
  }
  if (examFeeStatus === "REFUND_PENDING") {
    return {
      label: EXAM_FEE_STATUS_LABELS.REFUND_PENDING,
      tone: EXAM_FEE_STATUS_TONE.REFUND_PENDING,
    };
  }
  if (examFeePaid === null) {
    return { label: "Không có phí", tone: "neutral" };
  }
  if (examFeePaid) {
    return {
      label: EXAM_FEE_STATUS_LABELS.PAID,
      tone: EXAM_FEE_STATUS_TONE.PAID,
    };
  }
  return { label: unpaidLabel, tone: "warning" };
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Tiền mặt",
  VNPAY: "VNPay",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  SUCCESS: "Thành công",
  PENDING: "Đang chờ xác nhận",
  FAILED: "Thất bại",
};
export const PAYMENT_STATUS_TONE: Record<PaymentStatus, StatusTone> = {
  SUCCESS: "success",
  PENDING: "warning",
  FAILED: "danger",
};

/**
 * Trạng thái lượt trong hàng chờ khám (`visit_exam_queue.exam_status`, plan 261111-0208 mục 2).
 * `PENDING_PAYMENT`: walk-in chưa thu phí, chưa có số thứ tự. `AWAITING_CONCLUSION`: đã chỉ định
 * cận lâm sàng, bác sĩ chờ kết quả để ghi kết luận.
 */
export type ExamQueueStatus =
  | "PENDING_PAYMENT"
  | "WAITING"
  | "CALLED"
  | "ABSENT"
  | "IN_EXAMINATION"
  | "AWAITING_CONCLUSION"
  | "COMPLETED"
  | "CANCELLED";

export const EXAM_QUEUE_STATUS_LABELS: Record<ExamQueueStatus, string> = {
  PENDING_PAYMENT: "Chờ thu phí",
  WAITING: "Chờ khám",
  CALLED: "Đã gọi",
  ABSENT: "Vắng mặt",
  IN_EXAMINATION: "Đang khám",
  AWAITING_CONCLUSION: "Chờ kết luận",
  COMPLETED: "Đã khám xong",
  CANCELLED: "Đã hủy",
};
/** Trạng thái chỉ định cận lâm sàng từ BE (ServiceOrderStatus). Khác với `ServiceOrderStatus` ở trên (mock cũ). */
export type ClinicalOrderStatus = "ORDERED" | "RESULTS_AVAILABLE" | "CANCELLED";
/** Thanh toán của một chỉ định cận lâm sàng từ BE (ServiceOrderPaymentStatus). */
export type ClinicalOrderPaymentStatus = "PENDING_PAYMENT" | "PAID";

export const CLINICAL_ORDER_STATUS_LABELS: Record<ClinicalOrderStatus, string> =
  {
    ORDERED: "Đã chỉ định",
    RESULTS_AVAILABLE: "Đã có kết quả",
    CANCELLED: "Đã hủy",
  };
export const CLINICAL_ORDER_STATUS_TONE: Record<
  ClinicalOrderStatus,
  StatusTone
> = {
  ORDERED: "info",
  RESULTS_AVAILABLE: "success",
  CANCELLED: "neutral",
};
export const CLINICAL_ORDER_PAYMENT_LABELS: Record<
  ClinicalOrderPaymentStatus,
  string
> = {
  PENDING_PAYMENT: "Chưa thanh toán",
  PAID: "Đã thanh toán",
};
export const CLINICAL_ORDER_PAYMENT_TONE: Record<
  ClinicalOrderPaymentStatus,
  StatusTone
> = {
  PENDING_PAYMENT: "warning",
  PAID: "success",
};

export const EXAM_QUEUE_STATUS_TONE: Record<ExamQueueStatus, StatusTone> = {
  PENDING_PAYMENT: "warning",
  WAITING: "info",
  CALLED: "info",
  ABSENT: "warning",
  IN_EXAMINATION: "success",
  AWAITING_CONCLUSION: "info",
  COMPLETED: "success",
  CANCELLED: "neutral",
};
