export function shiftPeriodLabel(startTime: string) {
  const hour = Number(startTime.slice(0, 2));
  if (hour < 12) return "Ca sáng";
  if (hour < 17) return "Ca chiều";
  return "Ca tối";
}

/** Các khoảng dùng để trình bày; ca gốc và khung thao tác vẫn giữ nguyên. */
export function shiftPeriods(startTime: string, endTime: string) {
  const minutes = (time: string) => {
    const [hour, minute] = time.split(":").map(Number);
    return hour * 60 + minute;
  };
  const format = (value: number) =>
    `${String(Math.floor((value % 1440) / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
  const start = minutes(startTime);
  let end = minutes(endTime);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return [];
  if (end <= start) end += 1440;
  const periods: { label: string; start: string; end: string }[] = [];
  for (let cursor = start; cursor < end;) {
    const day = Math.floor(cursor / 1440) * 1440;
    const withinDay = cursor - day;
    const boundary =
      day + (withinDay < 720 ? 720 : withinDay < 1020 ? 1020 : 1440);
    const next = Math.min(end, boundary);
    periods.push({
      label: shiftPeriodLabel(format(cursor)),
      start: format(cursor),
      end: format(next),
    });
    cursor = next;
  }
  return periods;
}
import type { Shift } from "../types/shift";

export function shiftDisplayPeriods(shift: Shift) {
  const periods = (shift.segments ?? [shift]).flatMap((segment) =>
    shiftPeriods(segment.startTime, segment.endTime),
  );
  return periods.filter(
    (period, index) =>
      periods.findIndex((candidate) => candidate.label === period.label) ===
      index,
  );
}
