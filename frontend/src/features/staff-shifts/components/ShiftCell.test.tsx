import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ShiftCell } from "./ShiftCell";
import type { Shift } from "../types/shift";

it("hiển thị trực thay trên ca được chuyển và không đánh dấu ca bình thường", () => {
  const shift: Shift = {
    id: "1",
    date: "2026-12-04",
    startTime: "07:30",
    endTime: "08:30",
    staffId: "staff",
    staffName: "An",
    role: "RECEPTIONIST",
    roomId: "room",
    roomName: "Quầy 1",
    roomCategory: "RECEPTION",
    allowedActions: ["view"],
    substitute: true,
  };
  render(
    <ShiftCell
      staffId="staff"
      staffName="An"
      date={shift.date}
      shifts={[shift, { ...shift, id: "2", substitute: false }]}
      past={false}
      row={0}
      col={0}
      active
      onActivate={vi.fn()}
      onOpenShift={vi.fn()}
      onAddShift={vi.fn()}
    />,
  );
  expect(screen.getAllByText("Trực thay")).toHaveLength(1);
  expect(
    screen.getByRole("button", { name: /Trực thay, Ca sáng/ }),
  ).toBeInTheDocument();
});

it("hiển thị cả buổi sáng và chiều cho một ca kéo dài qua trưa", async () => {
  const shift: Shift = {
    id: "long",
    date: "2028-11-01",
    startTime: "07:30",
    endTime: "15:00",
    staffId: "staff",
    staffName: "An",
    role: "RECEPTIONIST",
    roomId: "room",
    roomName: "Quầy 1",
    roomCategory: "RECEPTION",
    allowedActions: ["view"],
  };
  const onOpenShift = vi.fn();
  render(
    <ShiftCell
      staffId="staff"
      staffName="An"
      date={shift.date}
      shifts={[shift]}
      past={false}
      row={0}
      col={0}
      active
      onActivate={vi.fn()}
      onOpenShift={onOpenShift}
      onAddShift={vi.fn()}
    />,
  );
  const morning = screen.getByRole("button", { name: /Ca sáng, 07:30–12:00/ });
  const afternoon = screen.getByRole("button", {
    name: /Ca chiều, 12:00–15:00/,
  });
  morning.click();
  afternoon.click();
  expect(onOpenShift).toHaveBeenCalledTimes(2);
  expect(onOpenShift).toHaveBeenNthCalledWith(1, shift, "Ca sáng");
  expect(onOpenShift).toHaveBeenNthCalledWith(2, shift, "Ca chiều");
});

it("không hiện buổi chiều khi các đoạn thực tế không có giờ chiều", () => {
  const shift: Shift = {
    id: "group",
    date: "2028-11-01",
    startTime: "11:00",
    endTime: "18:00",
    staffId: "staff",
    staffName: "An",
    role: "RECEPTIONIST",
    roomId: "room",
    roomName: "Quầy 1",
    roomCategory: "RECEPTION",
    allowedActions: ["view"],
  };
  shift.segments = [
    { ...shift, id: "morning", endTime: "12:00" },
    { ...shift, id: "evening", startTime: "17:00" },
  ];
  render(
    <ShiftCell
      staffId="staff"
      staffName="An"
      date={shift.date}
      shifts={[shift]}
      past={false}
      row={0}
      col={0}
      active
      onActivate={vi.fn()}
      onOpenShift={vi.fn()}
      onAddShift={vi.fn()}
    />,
  );
  expect(screen.getByText("Ca sáng")).toBeInTheDocument();
  expect(screen.getByText("Ca tối")).toBeInTheDocument();
  expect(screen.queryByText("Ca chiều")).not.toBeInTheDocument();
});
