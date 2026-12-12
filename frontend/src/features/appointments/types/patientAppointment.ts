import type { CareRelationship } from "@/lib/domain/careRelationship";
import type {
  AppointmentStatus,
  ExamFeeStatus,
} from "@/lib/domain/clinicVisit";
import type { DoctorRef } from "./appointment";

// Lịch hẹn nhìn từ khu bệnh nhân (UC23, UC24): hình trả của GET /api/v1/appointments và
// GET /api/v1/appointments/{id}. Khác BookedAppointment (kết quả đặt): có người khám kèm quan hệ,
// lượt khám, cờ bác sĩ vắng và `allowedActions` (BE quyết; FE chỉ vẽ nút có trong mảng).
// Ngày theo YYYY-MM-DD, thời điểm ISO có +07:00, tiền số nguyên VND, enum UPPER_SNAKE.

/** Việc người bệnh làm được với một lịch. */
export type PatientAppointmentAction = "cancel" | "payExamFee" | "reschedule";

/** Tab: sắp tới (Đã đặt, sớm trước) hoặc đã qua (các trạng thái khác, mới trước). */
export type AppointmentWhen = "upcoming" | "past";

export interface PatientAppointment {
  id: string;
  /** ISO +07:00 */
  startAt: string;
  /** Luôn ghi "của ai": tên và quan hệ với tài khoản. */
  patient: { id: string; fullName: string; relationship: CareRelationship };
  /** Có khi đã check-in, để mở tiến độ lượt khám. */
  visitId: string | null;
  service: { id: string; name: string };
  doctor: DoctorRef;
  roomName: string;
  isFollowUp: boolean;
  status: AppointmentStatus;
  /** ISO-8601; chỉ có khi `status` là AWAITING_PAYMENT (lịch đang giữ giờ chờ thanh toán). */
  paymentDeadline?: string | null;
  examFee: { amount: number; status: ExamFeeStatus };
  /** Bác sĩ vắng và chưa có người thay (UC22 AF1): lịch vẫn Đã đặt. */
  doctorUnavailable: boolean;
  /** Admin đã mở quyền hoàn tiền do không có bác sĩ thay thế. */
  refundEligible?: boolean;
  /** Yêu cầu hoàn tiền bệnh nhân đã chọn khi bác sĩ không khám được (null nếu chưa có). */
  refund?: PatientRefund | null;
  /** Số lần người bệnh đã tự đổi lịch (không tính lễ tân/quản trị). */
  patientRescheduleCount?: number;
  /** Số lần tự đổi lịch còn lại (tối đa 2). */
  remainingReschedules?: number;
  maxPatientReschedules?: number;
  /** Số thứ tự tiếp nhận trong ngày (tính theo giờ hẹn trước khi check-in). */
  receptionQueueNumber?: number | null;
  /** Vị trí quầy lễ tân đang gọi bệnh nhân vào làm thủ tục (ví dụ "Quầy lễ tân 02"). */
  calledCounterLabel?: string | null;
  allowedActions: PatientAppointmentAction[];
}

/** Cách nhận tiền hoàn: tại quầy phòng khám hoặc chuyển khoản. */
export type RefundMethod = "COUNTER" | "BANK_TRANSFER";

/** Phản hồi của bệnh nhân sau khi phòng khám ghi nhận đã hoàn tiền (chuyển khoản hoặc tại quầy). */
export type RefundReceiptStatus = "RECEIVED" | "NOT_RECEIVED";

export interface PatientRefund {
  method: RefundMethod;
  status: "REFUND_PENDING" | "REFUNDED";
  /** YYYY-MM-DD, chỉ có với COUNTER. */
  pickupDate: string | null;
  bankShortName: string | null;
  /** Số tài khoản đã che (BE che), chỉ có với BANK_TRANSFER. */
  maskedAccountNumber: string | null;
  receiptStatus: RefundReceiptStatus | null;
}

export interface PatientAppointmentQuery {
  when: AppointmentWhen;
  /** Mã hồ sơ đã gắn (`LinkedProfile.id`); bỏ trống = mọi hồ sơ của tài khoản. */
  patientId?: string;
}
