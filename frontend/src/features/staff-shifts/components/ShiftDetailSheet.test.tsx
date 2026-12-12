import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import type { DoctorShiftSlots, Shift } from "../types/shift";

const api = vi.hoisted(() => ({
  getDoctorShiftSlots: vi.fn(),
  publishDoctorShift: vi.fn(),
  setDoctorShiftSlotBlocked: vi.fn(),
  cancelDutySlot: vi.fn(),
  restoreDutySlot: vi.fn(),
  reassignDutySlot: vi.fn(),
  previewDutySlotReassignment: vi.fn(),
  listUnavailableStaffIds: vi.fn().mockResolvedValue([]),
}));
vi.mock("../api/shiftApi", () => api);

import { ShiftDetailSheet } from "./ShiftDetailSheet";

it("phân biệt sáng chiều nhưng giữ nguyên khung trực đi qua 12 giờ", async () => {
  const staffShift: Shift = {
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
  render(
    <ShiftDetailSheet
      shift={staffShift}
      onOpenChange={vi.fn()}
      onEdit={vi.fn()}
      onUpdated={vi.fn()}
    />,
  );
  expect(
    screen.getByText("Ca sáng / Ca chiều · Chi tiết ca"),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Ca sáng: 11:30–12:00 · Ca chiều: 12:00–12:30"),
  ).toBeInTheDocument();
  expect(
    await screen.findByRole("button", {
      name: "Thao tác với khung 11:30–12:30",
    }),
  ).toBeInTheDocument();
});

it("chỉ hiện khung giao với buổi được chọn", () => {
  const staffShift: Shift = {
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
  const { rerender } = render(
    <ShiftDetailSheet
      shift={staffShift}
      period="Ca sáng"
      onOpenChange={vi.fn()}
      onEdit={vi.fn()}
      onUpdated={vi.fn()}
    />,
  );
  expect(screen.getByText("Ca sáng · Chi tiết ca")).toBeInTheDocument();
  expect(screen.getByText("07:30–08:30")).toBeInTheDocument();
  expect(screen.getByText("11:30–12:30")).toBeInTheDocument();
  expect(screen.queryByText("12:30–13:30")).not.toBeInTheDocument();
  rerender(
    <ShiftDetailSheet
      shift={staffShift}
      period="Ca chiều"
      onOpenChange={vi.fn()}
      onEdit={vi.fn()}
      onUpdated={vi.fn()}
    />,
  );
  expect(screen.getByText("Ca chiều · Chi tiết ca")).toBeInTheDocument();
  expect(screen.queryByText("07:30–08:30")).not.toBeInTheDocument();
  expect(screen.getByText("11:30–12:30")).toBeInTheDocument();
  expect(screen.getByText("12:30–13:30")).toBeInTheDocument();
});

const shift: Shift = {
  id: "shift-1",
  date: "2028-11-01",
  startTime: "08:00",
  endTime: "09:00",
  staffId: "doctor-1",
  staffName: "BS. Minh Anh",
  role: "ORTHOPEDIC_DOCTOR",
  roomId: "room-1",
  roomName: "Phòng khám 1",
  roomCategory: "EXAMINATION",
  bookingPublished: false,
  allowedActions: ["edit", "delete"],
};

const slotData = (
  bookingPublished: boolean,
  status: "UNPUBLISHED" | "AVAILABLE" | "BLOCKED",
): DoctorShiftSlots => ({
  shiftId: "shift-1",
  doctorProfileId: "doctor-1",
  bookingPublished,
  counts: {
    total: 1,
    available: status === "AVAILABLE" ? 1 : 0,
    booked: 0,
    reserved: 0,
    blocked: status === "BLOCKED" ? 1 : 0,
    past: 0,
    unpublished: status === "UNPUBLISHED" ? 1 : 0,
  },
  slots: [
    {
      startTime: "2028-11-01T01:00:00Z",
      endTime: "2028-11-01T01:30:00Z",
      status,
    },
  ],
});

it("shows cancelled segments and sends actions using the active segment id", async () => {
  const user = userEvent.setup();
  api.cancelDutySlot.mockResolvedValue(undefined);
  const staffShift: Shift = {
    ...shift,
    role: "RECEPTIONIST",
    segments: [
      {
        ...shift,
        id: "active-a",
        role: "RECEPTIONIST",
        startTime: "08:00",
        endTime: "09:00",
      },
      {
        ...shift,
        id: "cancelled",
        role: "RECEPTIONIST",
        startTime: "09:00",
        endTime: "10:00",
        segmentStatus: "CANCELLED",
      },
      {
        ...shift,
        id: "active-b",
        role: "RECEPTIONIST",
        startTime: "10:00",
        endTime: "11:00",
      },
    ],
  };
  render(
    <ShiftDetailSheet
      shift={staffShift}
      onOpenChange={vi.fn()}
      onEdit={vi.fn()}
      onUpdated={vi.fn()}
    />,
  );
  expect(screen.getByText("Đã hủy")).toBeInTheDocument();
  api.restoreDutySlot.mockResolvedValue(undefined);
  await user.click(
    await screen.findByRole("button", {
      name: "Thao tác với khung 09:00–10:00",
    }),
  );
  await user.click(screen.getByRole("menuitem", { name: "Mở lại khung trực" }));
  await waitFor(() =>
    expect(api.restoreDutySlot).toHaveBeenCalledWith("cancelled"),
  );
  await user.click(
    await screen.findByRole("button", {
      name: "Thao tác với khung 10:00–11:00",
    }),
  );
  await user.click(screen.getByRole("menuitem", { name: "Hủy khung trực" }));
  await user.click(screen.getByRole("button", { name: "Hủy khung trực" }));
  await waitFor(() =>
    expect(api.cancelDutySlot).toHaveBeenCalledWith(
      "active-b",
      "2028-11-01T03:00:00.000Z",
      "2028-11-01T04:00:00.000Z",
    ),
  );
});

it("preserves seconds when cancelling a segment transferred during a duty slot", async () => {
  api.cancelDutySlot.mockResolvedValue(undefined);
  const user = userEvent.setup();
  render(
    <ShiftDetailSheet
      shift={{
        ...shift,
        id: "substitute",
        role: "RECEPTIONIST",
        startTime: "08:30",
        endTime: "09:00",
        startsAt: "2028-11-01T01:30:27.123456Z",
        endsAt: "2028-11-01T02:00:00Z",
      }}
      onOpenChange={vi.fn()}
      onEdit={vi.fn()}
      onUpdated={vi.fn()}
    />,
  );
  await user.click(
    await screen.findByRole("button", {
      name: "Thao tác với khung 08:30–09:00",
    }),
  );
  await user.click(screen.getByRole("menuitem", { name: "Hủy khung trực" }));
  await user.click(screen.getByRole("button", { name: "Hủy khung trực" }));
  await waitFor(() =>
    expect(api.cancelDutySlot).toHaveBeenCalledWith(
      "substitute",
      "2028-11-01T01:30:27.123456Z",
      "2028-11-01T02:00:00Z",
    ),
  );
});

beforeEach(() => {
  vi.clearAllMocks();
});

it("publishes a draft shift and lets the admin lock an available slot", async () => {
  api.getDoctorShiftSlots
    .mockResolvedValueOnce(slotData(false, "UNPUBLISHED"))
    .mockResolvedValueOnce(slotData(true, "AVAILABLE"))
    .mockResolvedValueOnce(slotData(true, "BLOCKED"));
  api.publishDoctorShift.mockResolvedValue({});
  api.setDoctorShiftSlotBlocked.mockResolvedValue(undefined);
  const onUpdated = vi.fn();
  const user = userEvent.setup();

  render(
    <ShiftDetailSheet
      shift={shift}
      onOpenChange={vi.fn()}
      onEdit={vi.fn()}
      onUpdated={onUpdated}
    />,
  );

  await screen.findByText("Bản nháp · chưa nhận lịch");
  await user.click(screen.getByRole("button", { name: "Công bố ca" }));
  await screen.findByText("Đã công bố");
  await user.click(await screen.findByRole("button", { name: "Khóa" }));

  await waitFor(() =>
    expect(api.setDoctorShiftSlotBlocked).toHaveBeenCalledWith(
      "doctor-1",
      "shift-1",
      "2028-11-01T01:00:00Z",
      true,
    ),
  );
  expect((await screen.findAllByText("Đã khóa")).length).toBeGreaterThan(0);
  expect(onUpdated).toHaveBeenCalledTimes(2);
});

it("shows the total doctor-shift slots and a count for every status", async () => {
  api.getDoctorShiftSlots.mockResolvedValue(slotData(false, "UNPUBLISHED"));

  render(
    <ShiftDetailSheet
      shift={shift}
      onOpenChange={vi.fn()}
      onEdit={vi.fn()}
      onUpdated={vi.fn()}
    />,
  );

  const summary = await screen.findByLabelText("Tổng hợp slot trong ca");
  expect(within(summary).getByText("Tổng slot trong ca")).toBeInTheDocument();
  expect(summary).toHaveTextContent("1slot");
  expect(
    within(summary).getByText("Chưa công bố").nextElementSibling,
  ).toHaveTextContent("1");
  expect(
    within(summary).getByText("Còn trống").nextElementSibling,
  ).toHaveTextContent("0");
  expect(
    within(summary).getByText("Đã đặt").nextElementSibling,
  ).toHaveTextContent("0");
  expect(
    within(summary).getByText("Đang giữ").nextElementSibling,
  ).toHaveTextContent("0");
  expect(
    within(summary).getByText("Đã khóa").nextElementSibling,
  ).toHaveTextContent("0");
  expect(
    within(summary).getByText("Đã qua").nextElementSibling,
  ).toHaveTextContent("0");
});

it("shows affected appointments and blocks reassignment when an appointment cannot be routed", async () => {
  api.getDoctorShiftSlots.mockResolvedValue(slotData(true, "AVAILABLE"));
  api.previewDutySlotReassignment.mockResolvedValue({
    canConfirm: false,
    items: [
      {
        appointmentId: "transfer-1",
        startsAt: "2028-11-01T01:00:00Z",
        endsAt: "2028-11-01T01:30:00Z",
        disposition: "TRANSFER",
        reason: null,
      },
      {
        appointmentId: "retain-1",
        startsAt: "2028-11-01T01:00:00Z",
        endsAt: "2028-11-01T01:30:00Z",
        disposition: "RETAIN",
        reason: null,
      },
      {
        appointmentId: "blocked-1",
        startsAt: "2028-11-01T01:30:00Z",
        endsAt: "2028-11-01T02:00:00Z",
        disposition: "BLOCKED",
        reason: "Bác sĩ chưa được phân công dịch vụ",
      },
    ],
  });
  const user = userEvent.setup();
  render(
    <ShiftDetailSheet
      shift={shift}
      staffOptions={[
        { staffId: "doctor-2", fullName: "Xuân", role: "ORTHOPEDIC_DOCTOR" },
      ]}
      onOpenChange={vi.fn()}
      onEdit={vi.fn()}
      onUpdated={vi.fn()}
    />,
  );
  await user.click(
    await screen.findByRole("button", {
      name: "Thao tác với khung 08:00–09:00",
    }),
  );
  await user.click(
    screen.getByRole("menuitem", { name: "Chuyển cho nhân viên khác" }),
  );
  expect(
    await screen.findByText("Bác sĩ chưa được phân công dịch vụ"),
  ).toBeInTheDocument();
  expect(screen.getByText("Lịch sẽ chuyển (1)")).toBeInTheDocument();
  expect(
    screen.getByText("Bác sĩ cũ tiếp tục phụ trách (1)"),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Chuyển slot" })).toBeDisabled();
  expect(api.reassignDutySlot).not.toHaveBeenCalled();
});

it("requires a successful preview before confirming a doctor transfer", async () => {
  api.getDoctorShiftSlots.mockResolvedValue(slotData(true, "AVAILABLE"));
  api.previewDutySlotReassignment.mockResolvedValue({
    canConfirm: true,
    items: [],
  });
  api.reassignDutySlot.mockResolvedValue(undefined);
  const user = userEvent.setup();
  render(
    <ShiftDetailSheet
      shift={shift}
      staffOptions={[
        { staffId: "doctor-2", fullName: "Xuân", role: "ORTHOPEDIC_DOCTOR" },
      ]}
      onOpenChange={vi.fn()}
      onEdit={vi.fn()}
      onUpdated={vi.fn()}
    />,
  );
  await user.click(
    await screen.findByRole("button", {
      name: "Thao tác với khung 08:00–09:00",
    }),
  );
  await user.click(
    screen.getByRole("menuitem", { name: "Chuyển cho nhân viên khác" }),
  );
  await screen.findByText("Lịch sẽ chuyển (0)");
  await user.click(screen.getByRole("button", { name: "Chuyển slot" }));
  await waitFor(() =>
    expect(api.reassignDutySlot).toHaveBeenCalledWith(
      "shift-1",
      "2028-11-01T01:00:00.000Z",
      "2028-11-01T02:00:00.000Z",
      "doctor-2",
    ),
  );
});

it("shows publish button for an ongoing draft shift even when allowedActions is view only, and hides it after shift ends", async () => {
  api.getDoctorShiftSlots.mockResolvedValue(slotData(false, "UNPUBLISHED"));
  const ongoingShift: Shift = {
    ...shift,
    date: "2026-12-07",
    startTime: "19:45",
    endTime: "23:30",
    startsAt: new Date(Date.now() - 30 * 60_000).toISOString(),
    endsAt: new Date(Date.now() + 180 * 60_000).toISOString(),
    allowedActions: ["view"],
  };
  const { rerender } = render(
    <ShiftDetailSheet
      shift={ongoingShift}
      onOpenChange={vi.fn()}
      onEdit={vi.fn()}
      onUpdated={vi.fn()}
    />,
  );

  expect(
    await screen.findByRole("button", { name: "Công bố ca" }),
  ).toBeInTheDocument();

  const endedShift: Shift = {
    ...ongoingShift,
    startsAt: new Date(Date.now() - 240 * 60_000).toISOString(),
    endsAt: new Date(Date.now() - 30 * 60_000).toISOString(),
  };
  rerender(
    <ShiftDetailSheet
      shift={endedShift}
      onOpenChange={vi.fn()}
      onEdit={vi.fn()}
      onUpdated={vi.fn()}
    />,
  );

  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Công bố ca" }),
    ).not.toBeInTheDocument(),
  );
});

it("khóa nhân viên đã báo nghỉ/bận trong dropdown và chọn người khả dụng tiếp theo", async () => {
  api.getDoctorShiftSlots.mockResolvedValue(slotData(true, "AVAILABLE"));
  api.listUnavailableStaffIds.mockResolvedValue(["doctor-2"]);
  api.previewDutySlotReassignment.mockResolvedValue({
    canConfirm: true,
    items: [],
  });
  const user = userEvent.setup();
  render(
    <ShiftDetailSheet
      shift={shift}
      staffOptions={[
        {
          staffId: "doctor-2",
          fullName: "BS. Khang",
          role: "ORTHOPEDIC_DOCTOR",
        },
        {
          staffId: "doctor-3",
          fullName: "BS. Quân",
          role: "ORTHOPEDIC_DOCTOR",
        },
      ]}
      onOpenChange={vi.fn()}
      onEdit={vi.fn()}
      onUpdated={vi.fn()}
    />,
  );
  await user.click(
    await screen.findByRole("button", {
      name: "Thao tác với khung 08:00–09:00",
    }),
  );
  await user.click(
    screen.getByRole("menuitem", { name: "Chuyển cho nhân viên khác" }),
  );

  const unavailableOption = await screen.findByRole("option", {
    name: "BS. Khang (Đã báo nghỉ/bận)",
  });
  expect(unavailableOption).toBeDisabled();
  const select = screen.getByLabelText(
    "Nhân viên nhận khung",
  ) as HTMLSelectElement;
  await waitFor(() => expect(select.value).toBe("doctor-3"));
});
