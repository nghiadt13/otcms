import type { MsgCode } from "@/lib/api/apiError";
import { addDaysIso, isRealIsoDate } from "@/lib/domain/dateRules";

// Validator thuần cho dialog thêm/sửa ca. Trả mã MSG theo trường; rỗng = hợp lệ.
// Ngày/giờ sai dùng MSG-34, trường trống dùng MSG-12 (phase-04 câu 13).

export interface ShiftFormValues {
  staffId: string;
  date: string;
  startTime: string;
  endTime: string;
  roomId: string;
  templateId: string | null;
}

export type ShiftFormField = keyof ShiftFormValues;
export type ShiftFormErrors = Partial<Record<ShiftFormField, MsgCode>>;

// Quy ước ca làm (mặc định đã chọn, khớp BE StaffShiftAdminServiceImpl): giờ theo bước 15 phút,
// ca dài 30 phút đến 12 giờ, chỉ xếp trước tối đa 365 ngày.
export const SHIFT_STEP_MINUTES = 15;
export const SHIFT_MIN_MINUTES = 30;
export const SHIFT_MAX_MINUTES = 12 * 60;
export const SHIFT_MAX_DAYS_AHEAD = 365;

const REQUIRED_TEXT: Record<ShiftFormField, string> = {
  staffId: "Chọn nhân viên.",
  date: "Chọn ngày.",
  startTime: "Nhập giờ bắt đầu.",
  endTime: "Nhập giờ kết thúc.",
  roomId: "Chọn phòng.",
  templateId: "Chọn mẫu ca hợp lệ.",
};

const INVALID_TEXT: Record<ShiftFormField, string> = {
  staffId: "Nhân viên này không nhận được ca.",
  date: `Chọn ngày từ hôm nay đến tối đa ${SHIFT_MAX_DAYS_AHEAD} ngày tới.`,
  startTime: `Giờ bắt đầu chưa hợp lệ, chọn theo bước ${SHIFT_STEP_MINUTES} phút.`,
  endTime: `Giờ kết thúc phải sau giờ bắt đầu, theo bước ${SHIFT_STEP_MINUTES} phút; ca dài từ ${SHIFT_MIN_MINUTES} phút đến ${SHIFT_MAX_MINUTES / 60} giờ.`,
  roomId: "Chọn phòng đang sẵn sàng.",
  templateId: "Chọn mẫu ca đang sử dụng.",
};

/** Câu hiển thị dưới ô cho một mã lỗi của trường (từ validator hoặc `fieldErrors` của BE). */
export function describeShiftFieldError(
  field: ShiftFormField,
  code: MsgCode,
): string {
  return code === "MSG-12" ? REQUIRED_TEXT[field] : INVALID_TEXT[field];
}

/** "HH:mm" -> phút trong ngày; sai định dạng -> NaN. */
export function timeToMinutes(value: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return Number.NaN;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours > 23 || minutes > 59 ? Number.NaN : hours * 60 + minutes;
}

export function validateShiftForm(
  values: ShiftFormValues,
  today: string,
  options: { requireStaff: boolean; templateSelected?: boolean },
): ShiftFormErrors {
  const errors: ShiftFormErrors = {};
  if (options.requireStaff && !values.staffId) errors.staffId = "MSG-12";
  if (!values.date) errors.date = "MSG-12";
  else if (
    !isRealIsoDate(values.date) ||
    values.date < today || // cả khi thêm và khi sửa
    values.date > addDaysIso(today, SHIFT_MAX_DAYS_AHEAD)
  )
    errors.date = "MSG-34";
  if (!options.templateSelected && !values.startTime)
    errors.startTime = "MSG-12";
  if (!options.templateSelected && !values.endTime) errors.endTime = "MSG-12";
  if (!values.roomId) errors.roomId = "MSG-12";

  if (!options.templateSelected && !errors.startTime && !errors.endTime) {
    const start = timeToMinutes(values.startTime);
    const end = timeToMinutes(values.endTime);
    if (Number.isNaN(start) || start % SHIFT_STEP_MINUTES !== 0)
      errors.startTime = "MSG-34";
    if (Number.isNaN(end) || end % SHIFT_STEP_MINUTES !== 0)
      errors.endTime = "MSG-34";
    if (!errors.startTime && !errors.endTime) {
      const length = end - start;
      if (length < SHIFT_MIN_MINUTES || length > SHIFT_MAX_MINUTES)
        errors.endTime = "MSG-34";
    }
  }
  return errors;
}
