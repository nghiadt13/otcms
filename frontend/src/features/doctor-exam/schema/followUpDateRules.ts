import { addDaysIso, addMonthsIso } from "@/lib/domain/dateRules";

// Ngày tái khám dự kiến (UC42 / BR-63): mốc nhanh tính từ hôm nay, và không đặt ngày đã qua khi đổi giá trị.

export type FollowUpOffset = { days?: number; months?: number };

/** Mốc nhanh từ `today` (yyyy-MM-dd); tháng kẹp về ngày cuối tháng đích (30/11 + 3 tháng = 28/02). */
export function followUpOffsetDate(
  today: string,
  offset: FollowUpOffset,
): string {
  let date = today;
  if (offset.days) date = addDaysIso(date, offset.days);
  if (offset.months) date = addMonthsIso(date, offset.months);
  return date;
}

/**
 * Ngày đổi so với đã lưu và đã qua so với `today`. Ngày đã lưu từ trước được giữ nguyên khi không đổi,
 * nên lượt cũ vẫn sửa được các mục khác (sửa kết quả, lưu lời dặn).
 */
export function isChangedPastFollowUpDate(
  value: string,
  stored: string,
  today: string,
): boolean {
  return value !== "" && value !== stored && value < today;
}
