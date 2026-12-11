// Hình JSON khớp 1-1 với contract `/api/v1/admin/shifts` (phase-04 mục 7).
import type { RoomType } from "@/lib/domain/clinicCategories";
import type { StaffRole } from "@/lib/domain/clinicRoles";

export type ShiftAction = "edit" | "delete" | "view";

export interface Shift {
  id: string;
  /** "2026-10-20" */
  date: string;
  /** "08:00" */
  startTime: string;
  endTime: string;
  /** Instant đầy đủ từ API để thao tác chính xác với đoạn bắt đầu giữa khung. */
  startsAt?: string;
  endsAt?: string;
  staffId: string;
  staffName: string;
  role: StaffRole;
  roomId: string;
  roomName: string;
  roomCategory: RoomType;
  allowedActions: ShiftAction[];
  templateId?: string | null;
  templateName?: string;
  /** Doctor appointment slots accept bookings only after an admin publishes the shift. */
  bookingPublished?: boolean;
  substitute?: boolean;
  originShiftId?: string | null;
  segmentStatus?: "ACTIVE" | "CANCELLED";
  segmented?: boolean;
  /** Các bản ghi gốc được giữ riêng để thao tác đúng đoạn ca. */
  segments?: Shift[];
}

export type DoctorShiftSlotStatus =
  "AVAILABLE" | "BOOKED" | "RESERVED" | "BLOCKED" | "PAST" | "UNPUBLISHED";

export interface DoctorShiftSlots {
  shiftId: string;
  doctorProfileId: string;
  bookingPublished: boolean;
  counts: {
    total: number;
    available: number;
    booked: number;
    reserved: number;
    blocked: number;
    past: number;
    unpublished: number;
  };
  slots: {
    startTime: string;
    endTime: string;
    status: DoctorShiftSlotStatus;
  }[];
}

export interface ShiftListQuery {
  from: string;
  to: string;
  staffId?: string;
  role?: StaffRole;
  roomId?: string;
}
export interface ShiftListResponse {
  items: Shift[];
}
export interface ShiftInput {
  staffId: string;
  date: string;
  startTime: string;
  endTime: string;
  roomId: string;
  templateId?: string | null;
  endDayOffset?: number;
}
export interface ShiftBatchInput {
  items: ShiftInput[];
}
export interface ShiftBatchItemResult {
  index: number;
  staffId: string;
  date: string;
  shiftId: string;
  outcome: "CREATED" | "DUPLICATE";
}
export interface ShiftBatchResponse {
  items: ShiftBatchItemResult[];
  createdCount: number;
  duplicateCount: number;
}
export type ShiftUpdateInput = Omit<ShiftInput, "staffId">;

export interface StaffOption {
  staffId: string;
  fullName: string;
  role: StaffRole;
}
export interface StaffOptionsResponse {
  items: StaffOption[];
}
export interface RoomOption {
  roomId: string;
  name: string;
  category: RoomType;
}
export interface RoomOptionsResponse {
  items: RoomOption[];
}

export interface AffectedAppointment {
  appointmentId: string;
  /** ISO có offset, "2026-10-20T08:30:00+07:00" */
  startAt: string;
  patientName: string;
  serviceName: string;
}
export interface AffectedAppointmentsResponse {
  shiftId: string;
  totalItems: number;
  items: AffectedAppointment[];
}

// Trạng thái UI, không phải API
export type ShiftPeriod = "week" | "day";
export type ShiftView = "grid" | "list";
