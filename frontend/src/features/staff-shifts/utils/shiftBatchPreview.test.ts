import { describe, expect, it } from "vitest";
import type { Shift } from "../types/shift";
import {
  previewShiftBatch,
  type ShiftBatchProposal,
} from "./shiftBatchPreview";

const existing: Shift[] = [
  {
    id: "existing",
    staffId: "staff-1",
    staffName: "Mai",
    role: "RECEPTIONIST",
    roomId: "room-1",
    roomName: "Quầy 1",
    roomCategory: "RECEPTION",
    date: "2026-12-07",
    startTime: "07:00",
    endTime: "12:00",
    templateId: "morning",
    allowedActions: ["edit", "delete"],
  },
];

const proposal = (
  patch: Partial<ShiftBatchProposal> = {},
): ShiftBatchProposal => ({
  staffId: "staff-1",
  roomId: "room-1",
  date: "2026-12-07",
  startTime: "07:00",
  endTime: "12:00",
  endDayOffset: 0,
  templateId: "morning",
  ...patch,
});

describe("previewShiftBatch", () => {
  it("recognizes exact existing assignments as idempotent duplicates", () => {
    expect(previewShiftBatch([proposal()], existing)).toEqual({
      duplicateCount: 1,
      conflictCount: 0,
    });
  });

  it("detects staff and room overlap but permits a different resource", () => {
    expect(
      previewShiftBatch(
        [proposal({ startTime: "08:00", endTime: "13:00" })],
        existing,
      ).conflictCount,
    ).toBe(1);
    expect(
      previewShiftBatch(
        [proposal({ staffId: "staff-2", roomId: "room-1" })],
        existing,
      ).conflictCount,
    ).toBe(1);
    expect(
      previewShiftBatch(
        [proposal({ staffId: "staff-2", roomId: "room-2" })],
        existing,
      ).conflictCount,
    ).toBe(0);
  });

  it("detects an overlap across midnight", () => {
    const overnight = {
      ...existing[0],
      startTime: "23:00",
      endTime: "01:00",
      date: "2026-12-06",
    };
    expect(
      previewShiftBatch(
        [
          proposal({
            date: "2026-12-07",
            startTime: "00:30",
            endTime: "02:00",
          }),
        ],
        [overnight],
      ).conflictCount,
    ).toBe(1);
  });

  it("treats equal local start/end times as a 24-hour existing shift", () => {
    const fullDay = {
      ...existing[0],
      date: "2026-12-06",
      startTime: "07:00",
      endTime: "07:00",
    };
    expect(
      previewShiftBatch(
        [
          proposal({
            date: "2026-12-07",
            startTime: "06:00",
            endTime: "08:00",
          }),
        ],
        [fullDay],
      ).conflictCount,
    ).toBe(1);
  });
});
