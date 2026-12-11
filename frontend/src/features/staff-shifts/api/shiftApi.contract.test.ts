import { beforeEach, afterEach, expect, it, vi } from "vitest";
const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  request.mockReset();
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllEnvs();
});
const input = {
  staffId: "staff",
  date: "2028-11-01",
  startTime: "08:00",
  endTime: "12:00",
  roomId: "room",
};
const shift = {
  ...input,
  id: "shift",
  staffName: "Lễ tân",
  role: "RECEPTIONIST",
  roomName: "Quầy",
  roomCategory: "EXAMINATION",
  allowedActions: ["edit", "delete"],
};
it("requests a doctor duty-transfer preview using the same interval and recipient as confirmation", async () => {
  const preview = {
    canConfirm: false,
    items: [
      {
        appointmentId: "a",
        startsAt: "2028-11-01T01:00:00Z",
        endsAt: "2028-11-01T01:30:00Z",
        disposition: "BLOCKED",
        reason: "Không đủ điều kiện",
      },
    ],
  };
  request.mockResolvedValue(preview);
  const api = await import("./shiftApi");
  const controller = new AbortController();
  expect(
    await api.previewDutySlotReassignment(
      "shift",
      "start",
      "end",
      "target",
      controller.signal,
    ),
  ).toEqual(preview);
  expect(request).toHaveBeenCalledWith(
    "/api/v1/admin/staff-shifts/shift/slots/reassign-preview",
    {
      method: "POST",
      body: JSON.stringify({
        startsAt: "start",
        endsAt: "end",
        targetStaffId: "target",
      }),
      signal: controller.signal,
    },
  );
});
it("creates and deletes staff shifts through the merged staff controller, not the doctor endpoint", async () => {
  request.mockImplementation(async (path, init) =>
    path.endsWith("staff-options")
      ? {
          items: [
            { staffId: "staff", fullName: "Lễ tân", role: "RECEPTIONIST" },
          ],
        }
      : init?.method === "POST"
        ? shift
        : { items: [] },
  );
  const api = await import("./shiftApi");
  expect(await api.createShift(input)).toEqual({ ...shift, templateId: null });
  await api.deleteShift("shift");
  expect(
    request.mock.calls.some(
      ([p, i]) =>
        p === "/api/v1/admin/staff-shifts" &&
        i?.body === JSON.stringify({ ...input, shiftTemplateId: null }),
    ),
  ).toBe(true);
  expect(request).toHaveBeenLastCalledWith("/api/v1/admin/staff-shifts/shift", {
    method: "DELETE",
  });
});
it("reads staff and doctor shifts without mutating the main workflow", async () => {
  request.mockImplementation(async (path) =>
    path.endsWith("staff-options")
      ? { items: [{ staffId: "d", fullName: "Doctor", role: "DOCTOR" }] }
      : path.includes("visit-rooms")
        ? {
            items: [
              {
                id: "room",
                type: "EXAMINATION",
                active: true,
                displayLabel: "P101",
              },
            ],
          }
        : path.includes("/doctors/d/shifts?")
          ? {
              items: [
                {
                  id: "ds",
                  doctorProfileId: "d",
                  roomId: "room",
                  startsAt: "2028-11-01T01:00:00Z",
                  endsAt: "2028-11-01T05:00:00Z",
                },
              ],
            }
          : { items: [shift] },
  );
  const api = await import("./shiftApi");
  const result = await api.listShifts({ from: "2028-11-01", to: "2028-11-01" });
  expect(result.items.map((s) => s.id).sort()).toEqual(["ds", "shift"]);
  expect(result.items.find((s) => s.id === "ds")).toMatchObject({
    date: "2028-11-01",
    startTime: "08:00",
    endTime: "12:00",
    roomId: "room",
  });
  const path = request.mock.calls.find(([p]) =>
    p.includes("/doctors/d/shifts?"),
  )![0];
  const query = new URL("http://local" + path).searchParams;
  expect(query.get("from")).toBe("2028-10-31T17:00:00.000Z");
  expect(query.get("to")).toBe("2028-11-01T17:00:00.000Z");
});
it("rejects a reversed date range before any backend request", async () => {
  const api = await import("./shiftApi");
  expect(
    await api
      .listShifts({ from: "2028-11-02", to: "2028-11-01" })
      .catch((e) => e.status),
  ).toBe(400);
  expect(request).not.toHaveBeenCalled();
});

it("includes active doctors even when the generic staff profile list is empty", async () => {
  request.mockImplementation(async (path) =>
    path.endsWith("doctor-profiles")
      ? {
          items: [
            {
              doctorProfileId: "doctor-only",
              fullName: "Doctor directory",
              inActiveDirectory: true,
            },
          ],
        }
      : { items: [] },
  );
  const api = await import("./shiftApi");
  expect((await api.listStaffOptions()).items).toContainEqual({
    staffId: "doctor-only",
    fullName: "Doctor directory",
    role: "ORTHOPEDIC_DOCTOR",
  });
});

it("submits multi-day assignments through the atomic bulk endpoint", async () => {
  const response = { items: [], createdCount: 2, duplicateCount: 0 };
  request.mockResolvedValue(response);
  const api = await import("./shiftApi");
  expect(
    await api.createShiftBatch({
      items: [
        { ...input, templateId: "template-1" },
        { ...input, date: "2028-11-02", templateId: "template-1" },
      ],
    }),
  ).toEqual(response);
  expect(request).toHaveBeenCalledWith("/api/v1/admin/staff-shifts/bulk", {
    method: "POST",
    body: JSON.stringify({
      items: [
        { ...input, shiftTemplateId: "template-1" },
        { ...input, date: "2028-11-02", shiftTemplateId: "template-1" },
      ],
    }),
  });
});

it("submits week copy with source and destination Mondays", async () => {
  const response = { items: [], createdCount: 1, duplicateCount: 0 };
  request.mockResolvedValue(response);
  const api = await import("./shiftApi");
  expect(await api.copyShiftWeek("2028-11-06", "2028-11-13")).toEqual(response);
  expect(request).toHaveBeenCalledWith("/api/v1/admin/staff-shifts/copy-week", {
    method: "POST",
    body: JSON.stringify({
      sourceWeekStart: "2028-11-06",
      targetWeekStart: "2028-11-13",
    }),
  });
});

it("publishes doctor shifts and mutates individual slot locks through the admin API", async () => {
  request.mockResolvedValue({ items: [], counts: {} });
  const api = await import("./shiftApi");
  await api.getDoctorShiftSlots("doctor-1", "shift-1");
  expect(request).toHaveBeenLastCalledWith(
    "/api/v1/admin/doctors/doctor-1/shifts/shift-1/slots",
    { signal: undefined },
  );

  await api.publishDoctorShift("doctor-1", "shift-1");
  expect(request).toHaveBeenLastCalledWith(
    "/api/v1/admin/doctors/doctor-1/shifts/shift-1/publish",
    { method: "POST" },
  );

  const startTime = "2028-11-01T01:00:00Z";
  await api.setDoctorShiftSlotBlocked("doctor-1", "shift-1", startTime, true);
  expect(request).toHaveBeenLastCalledWith(
    "/api/v1/admin/doctors/doctor-1/shifts/shift-1/slots/lock",
    { method: "POST", body: JSON.stringify({ startTime }) },
  );

  await api.setDoctorShiftSlotBlocked("doctor-1", "shift-1", startTime, false);
  expect(request).toHaveBeenLastCalledWith(
    "/api/v1/admin/doctors/doctor-1/shifts/shift-1/slots/lock",
    { method: "DELETE", body: JSON.stringify({ startTime }) },
  );
});
