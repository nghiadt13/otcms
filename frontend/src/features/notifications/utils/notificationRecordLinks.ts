import { ADMIN_ROUTES } from "@/lib/routes/adminRoutes";
import { DOCTOR_ROUTES } from "@/lib/routes/doctorRoutes";
import { OWNER_ROUTES } from "@/lib/routes/ownerRoutes";
import type {
  NotificationRecordKind,
  NotificationRelatedRecord,
} from "../types/notification";

/** Nhãn loại bản ghi liên quan, hiện trong chi tiết thông báo. */
export const RECORD_LABELS: Record<NotificationRecordKind, string> = {
  APPOINTMENT: "Lịch hẹn",
  VISIT: "Lượt khám",
  VISIT_RESULT: "Kết quả khám",
  PAYMENT: "Thanh toán",
  REVIEW: "Đánh giá",
  SHIFT_REQUEST: "Yêu cầu báo bận",
  REFUND_REQUEST: "Yêu cầu hoàn tiền",
};

/** Bản ghi liên quan → đường dẫn màn; null nghĩa là không mở được (ẩn nút Mở). */
export type NotificationRecordHrefResolver = (
  record: NotificationRelatedRecord,
) => string | null;

/** Mặc định cho khu admin (giữ hành vi cũ): chỉ lịch hẹn có màn đích. */
export const adminRecordHref: NotificationRecordHrefResolver = (record) =>
  !record.available
    ? null
    : record.kind === "APPOINTMENT"
      ? ADMIN_ROUTES.appointments
      : record.kind === "SHIFT_REQUEST"
        ? ADMIN_ROUTES.shiftUnavailabilityRequests
        : record.kind === "REFUND_REQUEST" || record.kind === "PAYMENT"
          ? ADMIN_ROUTES.refunds
          : null;

export const doctorRecordHref: NotificationRecordHrefResolver = (record) => {
  if (!record.available) return null;
  if (record.kind === "SHIFT_REQUEST") return DOCTOR_ROUTES.shiftRequests;
  if (record.kind === "APPOINTMENT") return DOCTOR_ROUTES.appointmentHistory;
  if (record.kind === "VISIT" || record.kind === "VISIT_RESULT")
    return DOCTOR_ROUTES.visitProgress;
  return null;
};

export const ownerRecordHref: NotificationRecordHrefResolver = (record) => {
  if (!record.available) return null;
  if (record.kind === "SHIFT_REQUEST")
    return OWNER_ROUTES.shiftUnavailabilityRequests;
  // Thông báo PAYMENT tới admin/owner là bệnh nhân báo chưa nhận được tiền hoàn.
  if (record.kind === "REFUND_REQUEST" || record.kind === "PAYMENT")
    return OWNER_ROUTES.refunds;
  return null;
};
