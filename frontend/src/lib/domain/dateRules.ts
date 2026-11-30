// Quy tắc ngày dùng chung (mirror của backend common/validation/BirthDateRule.java).
// Mọi hàm nhận/trả ngày dạng "yyyy-MM-dd" và nhận `today` từ ngoài để dễ test
// (lấy bằng todayIsoDate() trong lib/format/formatDate.ts, theo múi Asia/Ho_Chi_Minh).

export const MAX_AGE_YEARS = 120;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-02-31" hay "2026-13-01" trả false: ngày phải tồn tại thật trên lịch. */
export function isRealIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
  if (year < 1) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Cộng ngày trên lịch (không lệch múi giờ). */
export function addDaysIso(value: string, days: number): string {
  const [y, m, d] = value.split("-").map(Number);
  return toIso(new Date(Date.UTC(y, m - 1, d + days)));
}

/** Cộng tháng, kẹp về ngày cuối tháng đích: 2026-11-30 + 3 tháng = 2027-02-28 (không tràn sang tháng 3). */
export function addMonthsIso(value: string, months: number): string {
  const [y, m, d] = value.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  first.setUTCDate(Math.min(d, lastDay));
  return toIso(first);
}

/** Ngày sinh sớm nhất cho phép: today trừ MAX_AGE_YEARS năm. */
export function minBirthDate(today: string): string {
  return addMonthsIso(today, -12 * MAX_AGE_YEARS);
}

/** Ngày sinh hợp lệ: ngày thật, không sau hôm nay, không quá MAX_AGE_YEARS tuổi. */
export function isValidBirthDate(value: string, today: string): boolean {
  return isRealIsoDate(value) && value <= today && value >= minBirthDate(today);
}
