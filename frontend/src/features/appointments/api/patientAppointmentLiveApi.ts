import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/apiError";
import type { PageQuery, PageResponse } from "@/lib/api/pagination";
import { toQueryString } from "@/lib/api/pagination";
import { peekCurrentAccount } from "@/lib/auth/currentAccountApi";
import { listLinkedProfiles } from "@/lib/patient-scope/linkedProfilesApi";
import type { LinkedProfile } from "@/lib/patient-scope/types";
import type { AppointmentStatus } from "@/lib/domain/clinicVisit";
import type { RescheduleSlot } from "../components/RescheduleAppointmentDialog";
import { vnIsoOf } from "../schema/bookingTime";
import { isPatientCancellable } from "../schema/patientCancelWindow";
import type {
  PatientAppointment,
  PatientAppointmentAction,
  PatientAppointmentQuery,
  PatientRefund,
} from "../types/patientAppointment";

// Lớp API THẬT của lịch hẹn khu bệnh nhân (UC23, UC24). Backend: GET /api/v1/appointments (chỉ lịch
// của hồ sơ gắn với tài khoản đăng nhập), GET /api/v1/appointments/{id}, POST .../{id}/cancel.
// Trạng thái phí lấy từ billing qua DTO lịch; giá vẫn là snapshot dịch vụ của lịch.

interface AppointmentDto {
  id: string;
  patientProfileId: string;
  /** Tên hồ sơ người khám (backend có thể bỏ trống nếu hồ sơ không còn). */
  patientName?: string | null;
  serviceId: string;
  serviceName: string | null;
  servicePrice: number | null;
  doctorId: string;
  doctorDisplayName: string | null;
  /** CONFIRMED, AWAITING_PAYMENT, PAYMENT_EXPIRED, CANCELLED, NO_SHOW, CHECKED_IN… */
  status: string;
  /** PATIENT_ONLINE, RECEPTIONIST_ASSISTED hoặc DOCTOR_FOLLOW_UP. */
  bookingSource?: string;
  /** ISO-8601; chỉ có khi status là AWAITING_PAYMENT. */
  paymentDeadline?: string | null;
  startTime: string;
  endTime: string;
  examFeePaid: boolean | null;
  examFeeStatus?: string | null;
  visitId: string | null;
  sourceVisitId: string | null;
  patientRescheduleCount?: number | null;
  remainingReschedules?: number | null;
  maxPatientReschedules?: number | null;
  receptionQueueNumber?: number | null;
  calledCounterLabel?: string | null;
  doctorUnavailable?: boolean | null;
  refundEligible?: boolean | null;
  refund?: PatientRefund | null;
}

interface AppointmentPageDto {
  items: AppointmentDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

const DEFAULT_ROOM = "Phòng khám";

/** Trạng thái backend → trạng thái màn hình (đang khám/đã khám gộp vào "Đã tiếp nhận"). */
function toStatus(status: string): AppointmentStatus {
  switch (status) {
    case "CONFIRMED":
      return "BOOKED";
    case "AWAITING_PAYMENT":
      return "AWAITING_PAYMENT";
    case "PAYMENT_EXPIRED":
      return "PAYMENT_EXPIRED";
    case "CANCELLED":
      return "CANCELLED";
    case "NO_SHOW":
      return "NO_SHOW";
    case "CHECKED_IN":
      return "CHECKED_IN";
    default:
      return "CHECKED_IN";
  }
}

/** Hồ sơ đã gắn theo mã, để ghi đúng tên và quan hệ của người khám. Lỗi tải thì dùng tên trong lịch. */
async function linkedProfilesById(
  signal?: AbortSignal,
): Promise<Map<string, LinkedProfile>> {
  try {
    const { items } = await listLinkedProfiles(signal);
    return new Map(items.map((profile) => [profile.id, profile]));
  } catch {
    return new Map();
  }
}

/**
 * Việc người bệnh làm được (BE không trả danh sách này):
 * - Chưa trả phí: được hủy (>= 2 giờ trước giờ hẹn) và trả online.
 * - Đã trả phí: được hủy (>= 2 giờ trước giờ hẹn, phí không hoàn: BR-22, MSG-93); không tự đổi lịch trực tuyến.
 */
function allowedActionsOf(
  status: AppointmentStatus,
  dto: AppointmentDto,
  now: number,
  remainingReschedules: number,
): PatientAppointmentAction[] {
  if (status !== "BOOKED" || Date.parse(dto.startTime) <= now) return [];
  const actions: PatientAppointmentAction[] = [];
  const feePaid = dto.examFeePaid === true;
  if (isPatientCancellable(dto.startTime, now)) {
    actions.push("cancel");
    if (remainingReschedules > 0) actions.push("reschedule");
  }
  if (dto.servicePrice != null && !feePaid) actions.push("payExamFee");
  return actions;
}

function toPatientAppointment(
  dto: AppointmentDto,
  profiles: Map<string, LinkedProfile>,
): PatientAppointment {
  const linked = profiles.get(dto.patientProfileId);
  const backendStatus = toStatus(dto.status);
  const now = Date.now();
  const maxPatientReschedules = dto.maxPatientReschedules ?? 2;
  const patientRescheduleCount = dto.patientRescheduleCount ?? 0;
  const remainingReschedules =
    dto.remainingReschedules ??
    Math.max(0, maxPatientReschedules - patientRescheduleCount);
  // Trạng thái lấy nguyên từ backend (job phía server đóng lịch quá giờ). Lịch đã tới giờ thì
  // không còn thao tác nào cho bệnh nhân (allowedActionsOf), kể cả khi backend chưa kịp đóng.
  const status = backendStatus;
  return {
    id: dto.id,
    startAt: vnIsoOf(new Date(dto.startTime)),
    patient: {
      id: dto.patientProfileId,
      fullName:
        linked?.fullName ??
        dto.patientName ??
        peekCurrentAccount()?.displayName ??
        "",
      relationship: linked?.relationship ?? "SELF",
    },
    visitId: dto.visitId,
    service: { id: dto.serviceId, name: dto.serviceName ?? "Khám bệnh" },
    doctor: { id: dto.doctorId, fullName: dto.doctorDisplayName ?? "" },
    roomName: DEFAULT_ROOM,
    isFollowUp: dto.sourceVisitId !== null,
    status,
    paymentDeadline: dto.paymentDeadline ?? null,
    examFee: {
      amount: dto.servicePrice ?? 0,
      status:
        dto.servicePrice == null
          ? "NOT_REQUIRED"
          : dto.examFeeStatus === "REFUNDED"
            ? "REFUNDED"
            : dto.examFeeStatus === "REFUND_PENDING"
              ? "REFUND_PENDING"
              : dto.examFeePaid
                ? "PAID"
                : "PENDING_PAYMENT",
    },
    doctorUnavailable: Boolean(dto.doctorUnavailable),
    refundEligible: Boolean(dto.refundEligible),
    refund: dto.refund ?? null,
    patientRescheduleCount,
    remainingReschedules,
    maxPatientReschedules,
    receptionQueueNumber: dto.receptionQueueNumber ?? null,
    calledCounterLabel: dto.calledCounterLabel ?? null,
    allowedActions: allowedActionsOf(status, dto, now, remainingReschedules),
  };
}

/** Mã lỗi thô của backend → mã MSG mà màn hình lịch hẹn đã biết cách xử lý. */
const BACKEND_TO_MSG: Record<string, `MSG-${string}`> = {
  APPOINTMENT_NOT_FOUND: "MSG-29",
  APPOINTMENT_NOT_CHANGEABLE: "MSG-32",
  APPOINTMENT_CHANGE_TOO_LATE: "MSG-32",
  VALIDATION_FAILED: "MSG-31",
  BOOKING_WINDOW_VIOLATION: "MSG-31",
  BOOKING_TIME_IN_PAST: "MSG-30",
  DOCTOR_NOT_ELIGIBLE: "MSG-24",
};

function toAppointmentApiError(error: unknown): unknown {
  if (!(error instanceof ApiError) || !error.errorCode) return error;
  const code = BACKEND_TO_MSG[error.errorCode];
  return code ? new ApiError(error.status, { code }) : error;
}

/**
 * Backend lọc theo giờ kết thúc và trạng thái trước khi phân trang. Lịch giữ giờ chờ thanh toán
 * (AWAITING_PAYMENT / PAYMENT_EXPIRED) không bao giờ có trong danh sách: BE đã lọc nên FE không đoán
 * hay trừ thêm; `totalItems` lấy thẳng từ BE.
 */
export async function listMyAppointments(
  query: PatientAppointmentQuery & PageQuery,
  signal?: AbortSignal,
): Promise<PageResponse<PatientAppointment>> {
  const window = query.when.toUpperCase() as "UPCOMING" | "PAST";
  const [page, profiles] = await Promise.all([
    apiRequest<AppointmentPageDto>(
      `/api/v1/appointments${toQueryString({
        page: query.page,
        size: query.size,
        window,
        // Lọc theo người khám: không gửi thì backend trả mọi lịch của tài khoản.
        patientProfileId: query.patientId,
      })}`,
      { signal },
    ),
    linkedProfilesById(signal),
  ]);
  return {
    items: page.items.map((dto) => toPatientAppointment(dto, profiles)),
    page: page.page,
    size: page.size,
    totalItems: page.totalElements,
    totalPages: page.totalPages,
  };
}

/** GET /api/v1/appointments/{id} */
export async function getMyAppointment(
  id: string,
  signal?: AbortSignal,
): Promise<PatientAppointment> {
  try {
    const [dto, profiles] = await Promise.all([
      apiRequest<AppointmentDto>(`/api/v1/appointments/${id}`, { signal }),
      linkedProfilesById(signal),
    ]);
    return toPatientAppointment(dto, profiles);
  } catch (error) {
    throw toAppointmentApiError(error);
  }
}

/** POST /api/v1/appointments/{id}/cancel */
export async function cancelMyAppointment(
  id: string,
): Promise<PatientAppointment> {
  try {
    const dto = await apiRequest<AppointmentDto>(
      `/api/v1/appointments/${id}/cancel`,
      { method: "POST", body: JSON.stringify({}) },
    );
    return toPatientAppointment(dto, await linkedProfilesById());
  } catch (error) {
    throw toAppointmentApiError(error);
  }
}

/** GET /api/v1/appointments/{id}/reschedule-availability */
export async function getMyRescheduleSlots(
  id: string,
  date: string,
  signal?: AbortSignal,
): Promise<RescheduleSlot[]> {
  try {
    const params = new URLSearchParams({ from: date, to: date });
    const result = await apiRequest<{ slots: RescheduleSlot[] }>(
      `/api/v1/appointments/${encodeURIComponent(id)}/reschedule-availability?${params}`,
      { signal },
    );
    return result.slots;
  } catch (error) {
    throw toAppointmentApiError(error);
  }
}

/** PATCH /api/v1/appointments/{id}/reschedule */
export async function rescheduleMyAppointment(
  id: string,
  input: { doctorId: string; startTime: string },
): Promise<PatientAppointment> {
  try {
    const dto = await apiRequest<AppointmentDto>(
      `/api/v1/appointments/${encodeURIComponent(id)}/reschedule`,
      {
        method: "PATCH",
        body: JSON.stringify({
          doctorId: input.doctorId,
          startTime: input.startTime,
        }),
      },
    );
    return toPatientAppointment(dto, await linkedProfilesById());
  } catch (error) {
    throw toAppointmentApiError(error);
  }
}

/** Ngân hàng nhận tiền hoàn (danh sách dùng chung với BE). */
export interface RefundBank {
  bin: string;
  shortName: string;
  name: string;
}

/** GET /api/v1/refund-banks */
export function listRefundBanks(signal?: AbortSignal): Promise<RefundBank[]> {
  return apiRequest<RefundBank[]>("/api/v1/refund-banks", { signal });
}

/**
 * POST /api/v1/appointments/{id}/unavailability-refund/otp: gửi mã 6 số tới email tài khoản để
 * xác minh thông tin chuyển khoản. Lỗi giữ nguyên mã thô (RATE_LIMIT_EXCEEDED,
 * EMAIL_DELIVERY_UNAVAILABLE…) để hộp thoại báo đúng câu.
 */
export function requestRefundOtp(id: string): Promise<{ maskedEmail: string }> {
  return apiRequest<{ maskedEmail: string }>(
    `/api/v1/appointments/${encodeURIComponent(id)}/unavailability-refund/otp`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export type UnavailabilityRefundInput =
  | { method: "COUNTER"; refundDate: string }
  | {
      method: "BANK_TRANSFER";
      bankBin: string;
      accountNumber: string;
      accountName: string;
      otpCode: string;
    };

/**
 * POST /api/v1/appointments/{id}/unavailability-refund. Mã OTP sai/hết hạn: BE trả
 * REFUND_OTP_INVALID, giữ nguyên để hộp thoại báo dưới ô nhập.
 */
export async function requestUnavailabilityRefund(
  id: string,
  input: UnavailabilityRefundInput,
): Promise<void> {
  try {
    await apiRequest<void>(
      `/api/v1/appointments/${encodeURIComponent(id)}/unavailability-refund`,
      { method: "POST", body: JSON.stringify(input) },
    );
  } catch (error) {
    throw toAppointmentApiError(error);
  }
}

/** POST /api/v1/appointments/{id}/refund-receipt: bệnh nhân báo đã/chưa nhận tiền chuyển khoản. */
export async function confirmRefundReceipt(
  id: string,
  received: boolean,
): Promise<void> {
  try {
    await apiRequest<void>(
      `/api/v1/appointments/${encodeURIComponent(id)}/refund-receipt`,
      { method: "POST", body: JSON.stringify({ received }) },
    );
  } catch (error) {
    throw toAppointmentApiError(error);
  }
}
