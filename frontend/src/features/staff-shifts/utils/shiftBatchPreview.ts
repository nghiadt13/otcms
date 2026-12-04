import type { Shift } from "../types/shift";
import { timeToMinutes } from "../schema/shiftFieldRules";

export interface ShiftBatchProposal {
  staffId: string;
  roomId: string | null;
  date: string;
  startTime: string;
  endTime: string;
  endDayOffset: number;
  templateId: string | null;
}

export interface ShiftBatchPreview {
  duplicateCount: number;
  conflictCount: number;
}

interface Interval {
  staffId: string;
  roomId: string | null;
  templateId: string | null;
  startsAt: number;
  endsAt: number;
}

type IntervalInput = Pick<Shift, "staffId" | "date" | "startTime" | "endTime"> & {
  roomId: string | null;
  templateId?: string | null;
};

function interval(
  item: IntervalInput,
  endDayOffset?: number,
): Interval | null {
  const startMinutes = timeToMinutes(item.startTime);
  const endMinutes = timeToMinutes(item.endTime);
  if (
    Number.isNaN(startMinutes) ||
    Number.isNaN(endMinutes) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(item.date)
  )
    return null;
  const day = Date.parse(`${item.date}T00:00:00Z`);
  if (Number.isNaN(day)) return null;
  // Same-day zero-length shifts are invalid, so equal local times represent a 24-hour interval.
  const endOffset = endDayOffset ?? (endMinutes <= startMinutes ? 1 : 0);
  return {
    staffId: item.staffId,
    roomId: item.roomId || null,
    templateId: item.templateId ?? null,
    startsAt: day + startMinutes * 60_000,
    endsAt: day + (endOffset * 1440 + endMinutes) * 60_000,
  };
}

function exact(a: Interval, b: Interval) {
  return (
    a.staffId === b.staffId &&
    a.roomId === b.roomId &&
    a.templateId === b.templateId &&
    a.startsAt === b.startsAt &&
    a.endsAt === b.endsAt
  );
}

function conflicts(a: Interval, b: Interval) {
  const sameResource =
    a.staffId === b.staffId || (a.roomId !== null && a.roomId === b.roomId);
  return sameResource && a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

export function previewShiftBatch(
  proposals: ShiftBatchProposal[],
  existing: Shift[],
): ShiftBatchPreview {
  const occupied = existing
    .map((item) => interval(item))
    .filter((item): item is Interval => item !== null);
  const planned: Interval[] = [];
  let duplicateCount = 0;
  let conflictCount = 0;

  for (const proposal of proposals) {
    const candidate = interval(proposal, proposal.endDayOffset);
    if (!candidate) {
      conflictCount++;
      continue;
    }
    if (
      occupied.some((item) => exact(candidate, item)) ||
      planned.some((item) => exact(candidate, item))
    ) {
      duplicateCount++;
      continue;
    }
    if ([...occupied, ...planned].some((item) => conflicts(candidate, item))) {
      conflictCount++;
      continue;
    }
    planned.push(candidate);
  }

  return { duplicateCount, conflictCount };
}
