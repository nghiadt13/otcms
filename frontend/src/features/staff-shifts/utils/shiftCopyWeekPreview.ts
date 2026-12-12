import { addDays } from "@/lib/format/formatDate";
import type { ShiftTemplate } from "../api/shiftTemplateApi";
import {
  SHIFT_MAX_MINUTES,
  SHIFT_MIN_MINUTES,
  SHIFT_STEP_MINUTES,
  timeToMinutes,
} from "../schema/shiftFieldRules";
import type { Shift } from "../types/shift";
import type { ShiftBatchProposal } from "./shiftBatchPreview";

export function copyProposal(
  shift: Shift,
  targetWeekStart: string,
  dayOffset: number,
  template?: ShiftTemplate,
): ShiftBatchProposal {
  const useTemplate = !shift.segmented && template !== undefined;
  return {
    staffId: shift.staffId,
    roomId: shift.roomId || null,
    date: addDays(targetWeekStart, dayOffset),
    startTime: useTemplate
      ? template.startsAtLocal.slice(0, 5)
      : shift.startTime,
    endTime: useTemplate ? template.endsAtLocal.slice(0, 5) : shift.endTime,
    endDayOffset: useTemplate
      ? template.endDayOffset
      : shift.endTime <= shift.startTime
        ? 1
        : 0,
    templateId: shift.segmented ? null : (shift.templateId ?? null),
  };
}

/** Nhân viên không phải bác sĩ phải thỏa validation ca tùy chỉnh của backend. */
export function invalidCustomStaffCopy(shift: Shift): boolean {
  if (
    shift.role === "ORTHOPEDIC_DOCTOR" ||
    (shift.templateId && !shift.segmented)
  )
    return false;
  const start = timeToMinutes(shift.startTime);
  const end = timeToMinutes(shift.endTime);
  const hasSubMinute = (instant?: string) =>
    Boolean(instant && !/:00(?:\.0+)?(?:Z|[+-]\d\d:\d\d)$/.test(instant));
  return (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start % SHIFT_STEP_MINUTES !== 0 ||
    end % SHIFT_STEP_MINUTES !== 0 ||
    end - start < SHIFT_MIN_MINUTES ||
    end - start > SHIFT_MAX_MINUTES ||
    hasSubMinute(shift.startsAt) ||
    hasSubMinute(shift.endsAt)
  );
}
