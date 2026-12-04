import type { ReactNode } from "react";
import type { CareRelationship } from "@/lib/domain/careRelationship";
import type {
  AppointmentStatus,
  ExamFeeStatus,
} from "@/lib/domain/clinicVisit";
import type { DoctorRef } from "./appointment";

// Hình khớp JSON hợp đồng API đặt lịch (plan 261024-0512 phase-03 mục 6–7). Ngày YYYY-MM-DD,
// thời điểm ISO có offset +07:00, tiền số nguyên VND, enum UPPER_SNAKE.

/** Cỡ chữ và chạm: `portal` (khu bệnh nhân, chữ lớn) hoặc `staff` (khu Lễ tân, công cụ). */
export type BookingVariant = "patient" | "staff";

/** Người khám đã chọn. Khu bệnh nhân: hồ sơ đã gắn; khu Lễ tân: bệnh nhân đã tìm được. */
export interface BookingPatient {
  id: string;
  fullName: string;
  /** YYYY-MM-DD; `null` khi backend chưa trả (tài khoản tự đặt cho mình). */
  dateOfBirth: string | null;
  /** Quan hệ với tài khoản; khu Lễ tân và người khám lấy từ tài khoản luôn `null`. */
  relationship: CareRelationship | null;
}

/** Dịch vụ Khám đặt trực tuyến được (BR-60). Giá là giá hiện hành của BE. */
export interface BookableService {
  id: string;
  name: string;
  /** VND */
  price: number;
  bookingDetails: string | null;
}

/** Một giờ trống và các bác sĩ còn trống ở giờ đó (BR-20). */
export interface OpenTime {
  /** ISO +07:00 */
  startAt: string;
  /** Work shift that owns this slot; absent only in old mock fixtures. */
  shiftId?: string;
  /** ISO +07:00 */
  shiftStartsAt?: string;
  /** ISO +07:00 */
  shiftEndsAt?: string;
  doctors: DoctorRef[];
}

export interface OpenDay {
  /** YYYY-MM-DD */
  date: string;
  times: OpenTime[];
}

export interface OpenTimesResponse {
  serviceId: string;
  /** YYYY-MM-DD */
  from: string;
  /** YYYY-MM-DD */
  to: string;
  slotMinutes: number;
  /** ISO +07:00; FE ẩn giờ trước thời điểm này để không lệch đồng hồ máy. */
  serverNow: string;
  days: OpenDay[];
}

export interface OpenTimesQuery {
  serviceId: string;
  /** Để BE kiểm quyền đặt cho người này (BR-21). */
  patientId: string;
  /** YYYY-MM-DD; mặc định hôm nay. */
  from?: string;
  /** YYYY-MM-DD; mặc định `from` + 13 ngày, tối đa 14 ngày. */
  to?: string;
}

export interface CreateAppointmentRequest {
  patientId: string;
  serviceId: string;
  /** ISO +07:00 */
  startAt: string;
  /** null = phòng khám sắp xếp bác sĩ (BE gán một bác sĩ có ca giờ đó, UC21 N1.3). */
  doctorId: string | null;
  /** Published work shift selected with the slot. */
  shiftId?: string;
  /** Lý do khám, bệnh nhân nhập ở bước xác nhận (BE bắt buộc, tối đa 1000 ký tự). */
  purpose?: string;
  /**
   * Khu bệnh nhân tự đặt trực tuyến. Lớp thật bỏ qua (BE tự biết nguồn đặt từ tài khoản); kho giả
   * dùng để chọn đặt có giữ giờ chờ thanh toán (dịch vụ có phí) hay xác nhận ngay (lễ tân đặt hộ).
   */
  bookedOnline?: boolean;
}

/**
 * Lịch vừa đặt, hình trả về của POST. Không có SĐT, mã bệnh nhân hay thông tin nội bộ.
 * Lịch đặt xong luôn BOOKED (đã xác nhận, không giữ giờ). Dịch vụ có phí còn `examFee.status`
 * PENDING_PAYMENT cho tới khi trả: thanh toán là tùy chọn, trước giờ check-in.
 */
export interface BookedAppointment {
  id: string;
  /** ISO +07:00 */
  startAt: string;
  patient: { id: string; fullName: string };
  service: { id: string; name: string };
  doctor: DoctorRef;
  roomName: string;
  status: AppointmentStatus;
  /** Giá chốt lúc đặt (BR-59). */
  examFee: { amount: number; status: ExamFeeStatus };
  isFollowUp: boolean;
}

/**
 * Màn thanh toán của lịch vừa tạo (bước 5 của wizard, tùy chọn). Do trang ghép ở `app/` vì feature
 * này không import billing. Chỉ lịch còn phí khám chờ trả (`examFee.status` PENDING_PAYMENT) mới
 * được đưa tới bước này.
 */
export interface PaymentStepArgs {
  appointment: BookedAppointment;
  /** Gọi khi đã thanh toán xong (hoặc đã được xác nhận). */
  onFinish: (result: { paid: boolean }) => void;
}

export type PaymentRenderer = (args: PaymentStepArgs) => ReactNode;

/** Đặt cho chính chủ hay người phụ thuộc đã gắn (BR-21). */
export type BookedFor =
  { kind: "SELF" } | { kind: "DEPENDENT"; accountHolderName: string };

/**
 * Bản ghi đầy đủ trong kho giả dùng chung (xem api/bookingMockStore.ts). Các trường thêm so
 * với BookedAppointment chỉ để màn Lễ tân và danh sách lịch hẹn của bệnh nhân đọc; lớp API
 * trả ra ngoài phải chiếu về BookedAppointment.
 */
export interface StoredAppointment extends BookedAppointment {
  patientCode: string;
  patientDateOfBirth: string;
  /** null khi kho giả không có SĐT của người này. */
  patientPhone: string | null;
  bookedFor: BookedFor;
}
export type LoadBookingDoctorProfiles = (signal: AbortSignal) => Promise<{
  items: readonly {
    id: string;
    photoUrl: string | null;
    specialties: readonly string[];
  }[];
}>;
