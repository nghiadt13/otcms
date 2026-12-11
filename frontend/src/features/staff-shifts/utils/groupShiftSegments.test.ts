import { expect, it } from "vitest";
import type { Shift } from "../types/shift";
import { groupShiftSegments } from "./groupShiftSegments";

it("groups cancelled and active segments by original shift and employee", () => {
  const base: Shift = {
    id: "a",
    originShiftId: "original",
    segmentStatus: "ACTIVE",
    date: "2028-11-01",
    startTime: "08:30",
    endTime: "09:30",
    staffId: "staff-a",
    staffName: "Ngọc Anh",
    role: "RECEPTIONIST",
    roomId: "room",
    roomName: "Quầy",
    roomCategory: "RECEPTION",
    allowedActions: ["edit", "delete"],
  };
  const grouped = groupShiftSegments([
    { ...base, id: "c", startTime: "10:30", endTime: "11:30" },
    {
      ...base,
      id: "b",
      startTime: "09:30",
      endTime: "10:30",
      segmentStatus: "CANCELLED",
    },
    base,
    { ...base, id: "d", staffId: "staff-b" },
  ]);
  expect(grouped).toHaveLength(2);
  expect(grouped[0]).toMatchObject({
    startTime: "08:30",
    endTime: "11:30",
    allowedActions: ["view"],
  });
  expect(grouped[0].segments?.map((segment) => segment.id)).toEqual([
    "a",
    "b",
    "c",
  ]);
  expect(grouped[1].staffId).toBe("staff-b");
});
