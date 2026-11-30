import {
  SHIFT_MAX_DAYS_AHEAD,
  SHIFT_MAX_MINUTES,
  SHIFT_MIN_MINUTES,
  SHIFT_STEP_MINUTES,
} from "./shiftFieldRules";

const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:(\d{2})$/;

/**
 * Kiểm khoảng ca trực bác sĩ (ô datetime-local, đã đổi sang ISO). Mặc định giống ca nhân viên:
 * bước 15 phút, dài 30 phút đến 12 giờ, bắt đầu trong tương lai và không quá 365 ngày tới.
 * Trả câu lỗi hoặc null khi hợp lệ.
 */
export function validateDoctorInterval(
  startLocal: string,
  endLocal: string,
  startsAt: string,
  endsAt: string,
  nowMs: number,
): string | null {
  const startMs = new Date(startsAt).getTime();
  const endMs = new Date(endsAt).getTime();
  if (endMs <= startMs || startMs <= nowMs)
    return "Giờ bắt đầu phải ở tương lai; giờ kết thúc phải sau giờ bắt đầu.";
  for (const local of [startLocal, endLocal]) {
    const minutes = Number(LOCAL_DATE_TIME.exec(local)?.[1]);
    if (Number.isNaN(minutes) || minutes % SHIFT_STEP_MINUTES !== 0)
      return `Giờ chọn theo bước ${SHIFT_STEP_MINUTES} phút (00, 15, 30, 45).`;
  }
  const length = (endMs - startMs) / 60_000;
  if (length < SHIFT_MIN_MINUTES || length > SHIFT_MAX_MINUTES)
    return `Ca trực dài từ ${SHIFT_MIN_MINUTES} phút đến ${SHIFT_MAX_MINUTES / 60} giờ.`;
  if (startMs - nowMs > SHIFT_MAX_DAYS_AHEAD * 86_400_000)
    return `Chỉ xếp ca trước tối đa ${SHIFT_MAX_DAYS_AHEAD} ngày.`;
  return null;
}
