import type { Shift } from "../types/shift";

/** Gộp các đoạn của cùng ca và cùng nhân viên chỉ để trình bày. */
export function groupShiftSegments(shifts: Shift[]): Shift[] {
  const groups = new Map<string, Shift[]>();
  for (const shift of shifts) {
    const key = `${shift.staffId}|${shift.originShiftId ?? shift.id}`;
    groups.set(key, [...(groups.get(key) ?? []), shift]);
  }
  return [...groups.values()].map((segments) => {
    segments.sort((a, b) =>
      `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`),
    );
    const first = segments[0];
    if (segments.length === 1 && first.segmentStatus !== "CANCELLED")
      return first;
    return {
      ...first,
      endTime: segments[segments.length - 1].endTime,
      // Sửa/xóa một bản ghi không đại diện cho toàn bộ ca đã chia.
      allowedActions: ["view"],
      segments,
    };
  });
}
