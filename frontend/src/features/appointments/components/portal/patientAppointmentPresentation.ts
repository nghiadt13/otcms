import { CARE_RELATIONSHIP_LABELS } from "@/lib/domain/careRelationship";
import {
  EXAM_FEE_STATUS_LABELS,
  VISIT_TYPE_LABELS,
} from "@/lib/domain/clinicVisit";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { formatDate, formatTime } from "@/lib/format/formatDate";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";
import { dateOfStart, longWeekdayLabel } from "../../schema/bookingTime";
import type {
  PatientAppointment,
  PatientRefund,
} from "../../types/patientAppointment";

// Chữ hiển thị của lịch hẹn khu bệnh nhân. Không có luật nghiệp vụ: chỉ đổi dữ liệu BE thành chữ.

type Patient = PatientAppointment["patient"];
type ExamFee = PatientAppointment["examFee"];

/** "Thứ năm, 23/10/2026 · 08:30" */
export function appointmentWhenLabel(startAt: string): string {
  const date = dateOfStart(startAt);
  return `${longWeekdayLabel(date)}, ${formatDate(date)} · ${formatTime(startAt)}`;
}

/** Tiêu đề trang chi tiết: "Lịch khám ngày 23/10/2026". */
export const appointmentDetailTitle = (startAt: string): string =>
  `Lịch khám ngày ${formatDate(dateOfStart(startAt))}`;

/** "Nguyễn Văn An · Bản thân": luôn ghi người khám và quan hệ. */
export const patientOfLabel = (patient: Patient): string =>
  `${patient.fullName} · ${CARE_RELATIONSHIP_LABELS[patient.relationship]}`;

/** "Phí khám 200.000 ₫ · Chưa thanh toán" */
export const examFeeLabel = (examFee: ExamFee): string =>
  `Phí khám ${formatCurrencyVnd(examFee.amount)} · ${EXAM_FEE_STATUS_LABELS[examFee.status]}`;

export const visitTypeLabel = (isFollowUp: boolean): string =>
  isFollowUp ? VISIT_TYPE_LABELS.FOLLOW_UP : VISIT_TYPE_LABELS.FIRST_VISIT;

/**
 * Tên dịch vụ tách hai tầng cho thẻ lịch: "Khám Nội – Ngoại khoa với Giáo sư – Phó Giáo sư" →
 * tiêu đề "Khám Nội", dòng phụ "Ngoại khoa với Giáo sư – Phó Giáo sư". Không có dấu " – " thì chỉ
 * có tiêu đề.
 */
export function splitServiceName(name: string): {
  title: string;
  subtitle: string | null;
} {
  const index = name.indexOf(" – ");
  if (index < 0) return { title: name, subtitle: null };
  return { title: name.slice(0, index), subtitle: name.slice(index + 3) };
}

/** Ô ngày của thẻ lịch: { year: "2026", month: "11", day: "10", weekday: "Thứ ba" }. */
export function appointmentDateParts(startAt: string): {
  year: string;
  month: string;
  day: string;
  weekday: string;
} {
  const date = dateOfStart(startAt);
  return {
    year: date.slice(0, 4),
    month: String(Number(date.slice(5, 7))),
    day: String(Number(date.slice(8, 10))),
    // Viết hoa từng chữ ("Thứ Tư") cho khớp ô ngày của thẻ lịch sử khám.
    weekday: longWeekdayLabel(date).replace(/(^|\s)\S/g, (c) =>
      c.toUpperCase(),
    ),
  };
}

/** "08:30 thứ năm 23/10/2026": giờ và ngày trong câu xác nhận hủy. */
export function appointmentSentenceTime(startAt: string): string {
  const date = dateOfStart(startAt);
  return `${formatTime(startAt)} ${longWeekdayLabel(date).toLowerCase()} ${formatDate(date)}`;
}

/** Câu tiền khi hủy (BR-53): chỉ hiện khi phí đã trả trực tuyến. */
export const refundNotice = (examFee: ExamFee): string =>
  `Phí khám ${formatCurrencyVnd(examFee.amount)} đã thanh toán trực tuyến sẽ không được hoàn lại.`;

/**
 * Lịch đã hủy mà phí khám phải hoàn (phòng khám hủy, hoặc bệnh nhân chọn hoàn khi bác sĩ báo nghỉ):
 * nói rõ trạng thái tiền và cách nhận để bệnh nhân không phải đoán. Lịch còn hiệu lực hoặc phí không
 * hoàn thì null.
 */
export const cancelledRefundNotice = (
  status: PatientAppointment["status"],
  examFee: ExamFee,
  refund?: PatientRefund | null,
): string | null => {
  if (status !== "CANCELLED") return null;
  const amount = formatCurrencyVnd(examFee.amount);
  const account = refund
    ? [refund.bankShortName, refund.maskedAccountNumber]
        .filter(Boolean)
        .join(" ")
    : "";
  if (examFee.status === "REFUND_PENDING") {
    if (refund?.method === "COUNTER" && refund.pickupDate)
      return `Lịch hẹn đã bị hủy và phí khám ${amount} đã thanh toán đang chờ hoàn lại. Vui lòng đến quầy lễ tân phòng khám vào ngày ${formatDate(refund.pickupDate)} để nhận lại tiền.`;
    if (refund?.method === "BANK_TRANSFER")
      return `Lịch hẹn đã bị hủy và phí khám ${amount} đã thanh toán đang chờ hoàn lại qua chuyển khoản${account ? ` tới tài khoản ${account}` : ""}. Phòng khám sẽ báo cho bạn khi đã chuyển tiền.`;
    return `Lịch hẹn đã bị hủy và phí khám ${amount} đã thanh toán đang chờ hoàn lại. Phòng khám sẽ liên hệ với bạn về thời gian nhận tiền tại quầy lễ tân; bạn cũng có thể liên hệ lễ tân để được hỗ trợ.`;
  }
  if (examFee.status === "REFUNDED") {
    if (refund?.method === "BANK_TRANSFER") {
      const sent = `Lịch hẹn đã bị hủy và phòng khám đã chuyển khoản hoàn phí khám ${amount}${account ? ` tới tài khoản ${account}` : ""}.`;
      if (refund.receiptStatus === "RECEIVED")
        return `${sent} Bạn đã xác nhận đã nhận được tiền.`;
      if (refund.receiptStatus === "NOT_RECEIVED")
        return `${sent} Bạn đã báo chưa nhận được tiền; phòng khám sẽ kiểm tra và liên hệ với bạn.`;
      return `${sent} Vui lòng kiểm tra tài khoản và xác nhận bên dưới.`;
    }
    if (refund?.method === "COUNTER") {
      const paid = `Lịch hẹn đã bị hủy và phòng khám ghi nhận đã hoàn phí khám ${amount} cho bạn tại quầy.`;
      if (refund.receiptStatus === "RECEIVED")
        return `${paid} Bạn đã xác nhận đã nhận được tiền.`;
      if (refund.receiptStatus === "NOT_RECEIVED")
        return `${paid} Bạn đã báo chưa nhận được tiền; phòng khám sẽ kiểm tra và liên hệ với bạn.`;
      return `${paid} Vui lòng xác nhận bên dưới.`;
    }
    return `Lịch hẹn đã bị hủy và phí khám ${amount} đã được hoàn lại cho bạn.`;
  }
  return null;
};

/** Đường tới tiến độ lượt khám (phase 05) khi lịch đã có lượt khám. */
export const visitHrefOf = (visitId: string | null): string | null =>
  visitId ? PATIENT_ROUTES.visitDetail(visitId) : null;
