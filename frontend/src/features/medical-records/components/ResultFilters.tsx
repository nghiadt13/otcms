"use client";

import { CalendarDays } from "lucide-react";
import { useId } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { LinkedProfile } from "@/lib/patient-scope/types";
import { ProfileScopeSelect } from "@/components/patient/ProfileScopeSelect";
import {
  RESULT_TIME_RANGES,
  type ResultTimeRange,
} from "./resultVisitPresentation";

// Bộ lọc của danh sách: hàng ảnh đại diện chọn người khám (chỉ hiện khi có từ hai hồ sơ)
// và menu chọn khoảng thời gian.
export function ResultFilters({
  profiles,
  profileId,
  onProfileChange,
  timeRange,
  onTimeRangeChange,
}: {
  profiles: LinkedProfile[];
  profileId: string | undefined;
  onProfileChange: (profileId: string | undefined) => void;
  timeRange: ResultTimeRange;
  onTimeRangeChange: (range: ResultTimeRange) => void;
}) {
  const timeId = useId();
  const hasPicker = profiles.length > 1;
  return (
    <div className="space-y-4">
      {hasPicker ? (
        <ProfileScopeSelect
          onChange={onProfileChange}
          profiles={profiles}
          value={profileId}
        />
      ) : null}
      <div
        className={
          hasPicker
            ? "flex items-center justify-between gap-3 border-t pt-4"
            : "flex items-center justify-between gap-3"
        }
      >
        <span
          className="flex items-center gap-2 text-base font-semibold"
          id={timeId}
        >
          <CalendarDays aria-hidden className="size-4 text-muted-foreground" />
          Thời gian khám
        </span>
        {/* Menu dạng thẻ (Base UI Select) thay cho danh sách gốc của trình duyệt: nằm sát nút,
            bấm ra ngoài hoặc nhấn Esc là tự đóng. */}
        <Select
          items={RESULT_TIME_RANGES}
          onValueChange={(value) =>
            onTimeRangeChange((value ?? "ALL") as ResultTimeRange)
          }
          value={timeRange}
        >
          <SelectTrigger
            aria-labelledby={timeId}
            className="gap-2 border-transparent bg-transparent pl-3 text-base hover:bg-muted data-[size=default]:h-10 dark:bg-transparent"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent
            align="end"
            alignItemWithTrigger={false}
            className="min-w-48 p-1"
          >
            {RESULT_TIME_RANGES.map((range) => (
              <SelectItem
                className="py-2 text-base"
                key={range.value}
                value={range.value}
              >
                {range.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
