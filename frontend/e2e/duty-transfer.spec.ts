import { expect, test, type Page } from "@playwright/test";

const start = "2028-11-01T01:00:00.000Z";
const end = "2028-11-01T02:00:00.000Z";

async function setup(
  page: Page,
  blocked: boolean,
  onConfirm: (body: unknown) => void,
) {
  await page.addInitScript(() =>
    localStorage.setItem("otcms.auth.hasSession", "1"),
  );
  await page.route(/\/api\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const headers = {
      "access-control-allow-origin":
        request.headers().origin || "http://localhost:3000",
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
      "access-control-allow-headers": "authorization,content-type,x-csrf-token",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    let json: unknown = { items: [] };
    if (path === "/api/auth/csrf") json = { csrfToken: "test-csrf" };
    else if (path === "/api/auth/refresh")
      json = {
        accessToken: "test-token",
        expiresIn: 3600,
        accountId: "admin",
        accountType: "ADMIN",
      };
    else if (path === "/api/v1/me")
      json = {
        id: "admin",
        kind: "STAFF",
        displayName: "Admin",
        role: "ADMIN",
        accountType: "ADMIN",
        status: "ACTIVE",
        username: "admin",
        mustChangePassword: false,
      };
    else if (path === "/api/v1/admin/staff-shifts/staff-options")
      json = {
        items: [
          {
            staffId: "doctor-1",
            fullName: "Bác sĩ Khang",
            role: "ORTHOPEDIC_DOCTOR",
          },
          {
            staffId: "doctor-2",
            fullName: "Bác sĩ Xuân",
            role: "ORTHOPEDIC_DOCTOR",
          },
        ],
      };
    else if (path === "/api/v1/admin/doctor-profiles")
      json = {
        items: [
          {
            doctorProfileId: "doctor-1",
            fullName: "Bác sĩ Khang",
            inActiveDirectory: true,
          },
        ],
      };
    else if (path === "/api/v1/admin/visit-rooms")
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
    else if (path === "/api/v1/admin/doctors/doctor-1/shifts")
      json = {
        items: [
          {
            id: "shift-1",
            doctorProfileId: "doctor-1",
            startsAt: start,
            endsAt: end,
            roomId: "room-1",
            bookingPublished: true,
          },
        ],
      };
    else if (path === "/api/v1/admin/doctors/doctor-1/shifts/shift-1/slots")
      json = {
        shiftId: "shift-1",
        doctorProfileId: "doctor-1",
        bookingPublished: true,
        counts: {
          total: 0,
          available: 0,
          booked: 0,
          reserved: 0,
          blocked: 0,
          past: 0,
          unpublished: 0,
        },
        slots: [],
      };
    else if (path.endsWith("/slots/reassign-preview"))
      json = {
        canConfirm: !blocked,
        items: [
          {
            appointmentId: "waiting-1",
            startsAt: start,
            endsAt: end,
            disposition: "TRANSFER",
            reason: null,
          },
          {
            appointmentId: "called-1",
            startsAt: start,
            endsAt: end,
            disposition: "RETAIN",
            reason: null,
          },
          ...(blocked
            ? [
                {
                  appointmentId: "blocked-1",
                  startsAt: start,
                  endsAt: end,
                  disposition: "BLOCKED",
                  reason: "Bác sĩ nhận chưa được phân công dịch vụ.",
                },
              ]
            : []),
        ],
      };
    else if (path.endsWith("/slots/reassign") && request.method() === "POST") {
      onConfirm(request.postDataJSON());
      return route.fulfill({ status: 204, headers });
    }
    return route.fulfill({ status: 200, headers, json });
  });
  await page.goto("admin/staff-shifts?date=2028-11-01&period=week");
  await page.getByRole("button", { name: /Ca sáng.*Bác sĩ Khang/ }).click();
  await page
    .getByRole("button", { name: "Thao tác với khung 08:00–09:00" })
    .click();
  await page
    .getByRole("menuitem", { name: "Chuyển cho nhân viên khác" })
    .click();
  await page.getByLabel("Nhân viên nhận khung").selectOption("doctor-2");
}

test("admin previews waiting and called visits and confirms transfer", async ({
  page,
}) => {
  let submitted: unknown;
  await setup(page, false, (body) => {
    submitted = body;
  });
  await expect(page.getByText("Lịch sẽ chuyển (1)")).toBeVisible();
  await expect(
    page.getByText("Bác sĩ cũ tiếp tục phụ trách (1)"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Chuyển slot" }).click();
  await expect
    .poll(() => submitted)
    .toEqual({ startsAt: start, endsAt: end, targetStaffId: "doctor-2" });
});

test("admin sees the reason and cannot confirm a blocked appointment", async ({
  page,
}) => {
  let submitted = false;
  await setup(page, true, () => {
    submitted = true;
  });
  await expect(
    page.getByText("Bác sĩ nhận chưa được phân công dịch vụ."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Chuyển slot" }),
  ).toBeDisabled();
  expect(submitted).toBe(false);
});
