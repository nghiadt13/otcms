import type { LinkedProfile } from "@/lib/patient-scope/types";
import type { DoctorRef } from "../types/appointment";
import type {
  BookingPatient,
  OpenDay,
  OpenTime,
  OpenTimesResponse,
} from "../types/booking";
import { isBeforeServerNow, hhmmOfStart } from "./bookingTime";

// Trạng thái lựa chọn của luồng đặt lịch. Đổi bác sĩ hoặc ngày yêu cầu chọn lại giờ.

/** Khối có thể mở lại bằng "Đổi". */
export type BookingStepKey = "patient" | "service" | "date" | "time";

export interface BookingSelection {
  patientId: string | null;
  serviceId: string | null;
  /** YYYY-MM-DD */
  date: string | null;
  /** ISO +07:00 */
  startAt: string | null;
  shiftId: string | null;
  /** null khi bệnh nhân chưa chọn bác sĩ. */
  doctor: DoctorRef | null;
}

export const EMPTY_BOOKING_SELECTION: BookingSelection = {
  patientId: null,
  serviceId: null,
  date: null,
  startAt: null,
  shiftId: null,
  doctor: null,
};

/** Hồ sơ đã gắn của tài khoản thành người khám của luồng đặt (khu bệnh nhân). */
export const toBookingPatient = (profile: LinkedProfile): BookingPatient => ({
  id: profile.id,
  fullName: profile.fullName,
  dateOfBirth: profile.dateOfBirth,
  relationship: profile.relationship,
});

/**
 * Người khám chọn sẵn (ví dụ từ `?profileId=`). Chỉ nhận mã có trong danh sách người khám; mã khác
 * (hoặc không có) thì `null` và người dùng tự chọn.
 */
export function preselectedPatientId(
  requested: string | undefined,
  patients: readonly Pick<BookingPatient, "id">[],
): string | null {
  return requested !== undefined &&
    patients.some((patient) => patient.id === requested)
    ? requested
    : null;
}

/** Trạng thái đầu của luồng: chỉ người khám (nếu chọn sẵn) có giá trị, các khối khác để trống. */
export function initialBookingSelection(
  patientId: string | null,
): BookingSelection {
  return { ...EMPTY_BOOKING_SELECTION, patientId };
}

export type BookingSelectionAction =
  | { type: "selectPatient"; patientId: string }
  | { type: "selectService"; serviceId: string }
  | { type: "selectDate"; date: string }
  | { type: "selectTime"; startAt: string }
  | { type: "selectShift"; shiftId: string }
  | { type: "selectDoctor"; doctor: DoctorRef | null }
  | { type: "reopen"; step: BookingStepKey };

/** Xóa giá trị của `step` và các khối sau. */
function reopenStep(
  state: BookingSelection,
  step: BookingStepKey,
): BookingSelection {
  switch (step) {
    case "patient":
      return { ...EMPTY_BOOKING_SELECTION };
    case "service":
      return {
        ...state,
        serviceId: null,
        date: null,
        startAt: null,
        shiftId: null,
        doctor: null,
      };
    case "date":
      return { ...state, date: null, startAt: null, shiftId: null };
    case "time":
      return { ...state, startAt: null };
  }
}

export function bookingSelectionReducer(
  state: BookingSelection,
  action: BookingSelectionAction,
): BookingSelection {
  switch (action.type) {
    case "selectPatient":
      return { ...EMPTY_BOOKING_SELECTION, patientId: action.patientId };
    case "selectService":
      return {
        ...state,
        serviceId: action.serviceId,
        date: null,
        startAt: null,
        shiftId: null,
        doctor: null,
      };
    case "selectDate":
      return { ...state, date: action.date, startAt: null, shiftId: null };
    case "selectTime":
      return { ...state, startAt: action.startAt };
    case "selectShift":
      return { ...state, shiftId: action.shiftId, startAt: null };
    case "selectDoctor":
      return {
        ...state,
        doctor: action.doctor,
        date: action.doctor ? state.date : null,
        startAt: null,
        shiftId: null,
      };
    case "reopen":
      return reopenStep(state, action.step);
  }
}

export type StepState = "hidden" | "open" | "done";

export interface BookingStepStates {
  patient: StepState;
  service: StepState;
  date: StepState;
  time: StepState;
  /** Hiện sau khi chọn dịch vụ. */
  doctor: "hidden" | "open";
  /** Khối "Kiểm tra lại" hiện từ khi đã chọn dịch vụ; nút đặt chỉ bật khi đủ thông tin. */
  summary: boolean;
}

/**
 * Khối nào hiện, đang mở hay đã chọn. Khối chỉ hiện khi khối trước đã chọn. `hasPatientStep` là
 * true ở khu bệnh nhân (khối "Chọn người cần khám"); khu Lễ tân đã cố định người khám từ ngoài.
 */
export function bookingStepStates(
  selection: BookingSelection,
  hasPatientStep: boolean,
): BookingStepStates {
  const patient: StepState = !hasPatientStep
    ? "hidden"
    : selection.patientId
      ? "done"
      : "open";
  const serviceVisible = !hasPatientStep || selection.patientId !== null;
  const service: StepState = !serviceVisible
    ? "hidden"
    : selection.serviceId
      ? "done"
      : "open";
  const date: StepState =
    !selection.serviceId || !selection.doctor
      ? "hidden"
      : selection.date
        ? "done"
        : "open";
  const time: StepState =
    date !== "done" ? "hidden" : selection.startAt ? "done" : "open";
  return {
    patient,
    service,
    date,
    time,
    doctor: selection.serviceId ? "open" : "hidden",
    summary: selection.serviceId !== null,
  };
}

/** Giờ buổi sáng là trước 12:00 (giờ VN); còn lại là buổi chiều. */
export function groupTimesByPeriod(times: readonly OpenTime[]): {
  morning: OpenTime[];
  afternoon: OpenTime[];
} {
  const morning: OpenTime[] = [];
  const afternoon: OpenTime[] = [];
  for (const time of times)
    (hhmmOfStart(time.startAt) < "12:00" ? morning : afternoon).push(time);
  return { morning, afternoon };
}

/** Chỉ giữ ngày còn giờ đặt được, theo thứ tự từ sớm đến muộn. */
export function upcomingDays(response: OpenTimesResponse): OpenDay[] {
  return response.days
    .map((day) => ({
      date: day.date,
      times: day.times.filter(
        (time) =>
          time.doctors.length > 0 &&
          !isBeforeServerNow(time.startAt, response.serverNow),
      ),
    }))
    .filter((day) => day.times.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function daysForDoctor(days: readonly OpenDay[], doctorId: string) {
  return days
    .map((day) => ({
      ...day,
      times: day.times.filter((time) =>
        time.doctors.some((doctor) => doctor.id === doctorId),
      ),
    }))
    .filter((day) => day.times.length > 0);
}

export function preferredOpenDay(
  days: readonly OpenDay[],
  date: string | null,
): OpenDay | undefined {
  return days.find((day) => day.date === date) ?? days[0];
}

export function doctorsWithOpenTimes(days: readonly OpenDay[]): DoctorRef[] {
  const doctors = new Map<string, DoctorRef>();
  for (const day of days)
    for (const time of day.times)
      for (const doctor of time.doctors) doctors.set(doctor.id, doctor);
  return [...doctors.values()].sort((a, b) =>
    a.fullName.localeCompare(b.fullName, "vi"),
  );
}
