import { addDays, formatDate, todayIsoDate } from "@/lib/format/formatDate";
import type { ActivityLogItem } from "../types/activityLog";

export type ActivityDayGroup = {
  key: string;
  label: string;
  items: ActivityLogItem[];
};

const weekday = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  weekday: "long",
});

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Gom các dòng (đã sắp mới nhất trước) theo ngày giờ Việt Nam, giữ nguyên thứ tự.
 * Nhãn: "Hôm nay · Chủ Nhật, 13/12/2026", "Hôm qua · …" hoặc "Thứ Sáu, 11/12/2026".
 */
export function groupActivityByDay(
  items: ActivityLogItem[],
  now: Date = new Date(),
): ActivityDayGroup[] {
  const today = todayIsoDate(now);
  const todayText = formatDate(today);
  const yesterdayText = formatDate(addDays(today, -1));
  const groups: ActivityDayGroup[] = [];
  for (const item of items) {
    const day = formatDate(item.occurredAt);
    let group = groups.at(-1);
    if (!group || group.key !== day) {
      const date = new Date(item.occurredAt);
      const name = Number.isNaN(date.getTime())
        ? day
        : `${capitalize(weekday.format(date))}, ${day}`;
      const prefix =
        day === todayText
          ? "Hôm nay · "
          : day === yesterdayText
            ? "Hôm qua · "
            : "";
      group = { key: day, label: `${prefix}${name}`, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}
