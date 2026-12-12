import { expect, test } from "@playwright/test";

test("a doctor shift cannot receive bookings until admin publishes it", async ({
  page,
}) => {
  let published = false;
  let blocked = false;
  const doctorShift = {
    id: "shift-1",
    doctorProfileId: "doctor-1",
    startsAt: "2026-12-14T01:00:00Z",
    endsAt: "2026-12-14T02:00:00Z",
    roomId: "room-1",
    bookingPublished: false,
  };
  const slotsResponse = () => ({
    shiftId: "shift-1",
    doctorProfileId: "doctor-1",
    bookingPublished: published,
    counts: {
      total: 1,
      available: published && !blocked ? 1 : 0,
      booked: 0,
      reserved: 0,
      blocked: blocked ? 1 : 0,
      past: 0,
      unpublished: published ? 0 : 1,
    },
    slots: [
      {
        startTime: "2026-12-14T01:00:00Z",
        endTime: "2026-12-14T01:30:00Z",
        status: !published ? "UNPUBLISHED" : blocked ? "BLOCKED" : "AVAILABLE",
      },
    ],
  });

  await page.addInitScript(() =>
    localStorage.setItem("otcms.auth.hasSession", "1"),
  );
  await page.route(/\/api\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "access-control-allow-origin":
        request.headers().origin || "http://localhost:3000",
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
      "access-control-allow-headers": "authorization,content-type,x-csrf-token",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });

    let json: unknown = { items: [] };
    if (url.pathname === "/api/auth/csrf") json = { csrfToken: "test-csrf" };
    else if (url.pathname === "/api/auth/refresh")
      json = {
        accessToken: "test-token",
        expiresIn: 3600,
        accountId: "admin",
        accountType: "ADMIN",
      };
    else if (url.pathname === "/api/v1/me")
      json = {
        id: "admin",
        kind: "STAFF",
        displayName: "Quản trị viên",
        role: "ADMIN",
        accountType: "ADMIN",
        status: "ACTIVE",
        username: "admin",
        mustChangePassword: false,
      };
    else if (url.pathname === "/api/v1/admin/staff-shifts/staff-options")
      json = { items: [] };
    else if (url.pathname === "/api/v1/admin/doctor-profiles")
      json = {
        items: [
          {
            doctorProfileId: "doctor-1",
            fullName: "Bác sĩ Minh Anh",
            inActiveDirectory: true,
          },
        ],
      };
    else if (url.pathname === "/api/v1/admin/visit-rooms")
      json = {
        items: [
          {
            id: "room-1",
            roomCode: "P1",
            displayLabel: "Phòng khám 1",
            type: "EXAMINATION",
            active: true,
          },
        ],
      };
    else if (url.pathname === "/api/v1/admin/staff-shifts")
      json = { items: [] };
    else if (url.pathname === "/api/v1/admin/doctors/doctor-1/shifts")
      json = { items: [doctorShift] };
    else if (
      url.pathname === "/api/v1/admin/doctors/doctor-1/shifts/shift-1/slots"
    )
      json = slotsResponse();
    else if (
      url.pathname ===
        "/api/v1/admin/doctors/doctor-1/shifts/shift-1/publish" &&
      request.method() === "POST"
    ) {
      published = true;
      doctorShift.bookingPublished = true;
      json = { ...doctorShift, bookingPublished: true };
    } else if (
      url.pathname ===
      "/api/v1/admin/doctors/doctor-1/shifts/shift-1/slots/lock"
    ) {
      blocked = request.method() === "POST";
      return route.fulfill({ status: 204, headers });
    }
    return route.fulfill({ status: 200, headers, json });
  });

  await page.goto("admin/staff-shifts?date=2026-12-14&period=week");
  await page.getByRole("button", { name: /Ca sáng.*Bác sĩ Minh Anh/ }).click();
  const detail = page.getByRole("dialog");
  const summary = detail.getByRole("region", {
    name: "Tổng hợp slot trong ca",
  });
  const slots = detail.getByRole("list", { name: "Danh sách slot" });

  await expect(detail.getByText("Bản nháp · chưa nhận lịch")).toBeVisible();
  await expect(summary).toContainText("1slot");
  await expect(
    summary.getByText("Chưa công bố", { exact: true }),
  ).toBeVisible();
  await expect(slots.getByText("Chưa công bố", { exact: true })).toBeVisible();
  await expect(
    detail.getByRole("button", { name: "Công bố ca" }),
  ).toBeVisible();
  await expect(detail.getByRole("button", { name: "Khóa" })).toHaveCount(0);

  await detail.getByRole("button", { name: "Công bố ca" }).click();

  await expect(detail.getByText("Đã công bố")).toBeVisible();
  await expect(summary.getByText("Còn trống", { exact: true })).toBeVisible();
  await expect(slots.getByText("Còn trống", { exact: true })).toBeVisible();
  await expect(detail.getByRole("button", { name: "Khóa" })).toBeVisible();
  await detail.getByRole("button", { name: "Khóa" }).click();
  await expect(slots.getByText("Đã khóa", { exact: true })).toBeVisible();
  await detail.getByRole("button", { name: "Mở khóa" }).click();
  await expect(slots.getByText("Còn trống", { exact: true })).toBeVisible();
});
