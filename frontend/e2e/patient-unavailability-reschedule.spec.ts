import { expect, test, type Page } from "@playwright/test";

async function mockSession(page: Page, accountType: "ADMIN" | "PATIENT") {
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
      "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      "access-control-allow-headers": "authorization,content-type,x-csrf-token",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    if (url.pathname === "/api/auth/csrf")
      return route.fulfill({
        status: 200,
        headers,
        json: { csrfToken: "test-csrf" },
      });
    if (url.pathname === "/api/auth/refresh")
      return route.fulfill({
        status: 200,
        headers,
        json: {
          accessToken: "test-token",
          expiresIn: 3600,
          accountId:
            accountType === "ADMIN" ? "account-admin-1" : "account-patient-1",
          accountType,
        },
      });
    if (url.pathname === "/api/v1/me")
      return route.fulfill({
        status: 200,
        headers,
        json: {
          id: accountType === "ADMIN" ? "account-admin-1" : "account-patient-1",
          kind: accountType === "ADMIN" ? "STAFF" : "PATIENT",
          displayName:
            accountType === "ADMIN" ? "Quản trị viên" : "Nguyễn Xuân Anh",
          role: accountType,
          accountType,
          status: "ACTIVE",
          username: accountType === "ADMIN" ? "admin" : "patient",
          mustChangePassword: false,
        },
      });
    if (url.pathname === "/api/v1/me/patient-profiles")
      return route.fulfill({
        status: 200,
        headers,
        json: {
          items: [
            {
              patientProfileId: "p-1",
              fullName: "Nguyễn Xuân Anh",
              dateOfBirth: "1990-01-01",
              gender: "FEMALE",
            },
          ],
        },
      });
    if (url.pathname === "/api/v1/me/patient-profile")
      return route.fulfill({
        status: 200,
        headers,
        json: {
          patientProfileId: "p-1",
          fullName: "Nguyễn Xuân Anh",
          dateOfBirth: "1990-01-01",
          gender: "FEMALE",
        },
      });
    if (url.pathname === "/api/v1/me/notifications/unread-count")
      return route.fulfill({ status: 200, headers, json: { unreadCount: 0 } });
    return route.fallback();
  });
}

test.describe("Step 3 & 4: Admin offers refund & Patient chooses weekday or reschedules", () => {
  test("admin sends refund offer notification without picking a date", async ({
    page,
  }) => {
    const requestId = "11111111-1111-1111-1111-111111111111";
    const appointmentId = "22222222-2222-2222-2222-222222222222";

    await mockSession(page, "ADMIN");

    await page.route(
      "**/api/v1/admin/shift-unavailability-requests/counts",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            pending: 1,
            approved: 0,
            rejected: 0,
            withdrawn: 0,
          }),
        });
      },
    );

    await page.route(
      "**/api/v1/admin/shift-unavailability-requests?*",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            items: [
              {
                id: requestId,
                status: "PENDING",
                reason: "Nhà có việc",
                staffProfileId: "33333333-3333-3333-3333-333333333333",
                staffName: "BS. Trần Minh Khang",
                staffRole: "DOCTOR",
                startsAt: "2026-12-11T00:00:00Z",
                endsAt: "2026-12-12T00:00:00Z",
                createdAt: "2026-12-10T08:00:00Z",
                resolvedAt: null,
                resolutionNote: null,
                version: 1,
              },
            ],
            page: 0,
            size: 20,
            totalItems: 1,
            totalPages: 1,
          }),
        });
      },
    );

    await page.route(
      `**/api/v1/admin/shift-unavailability-requests/${requestId}/impact`,
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            request: {
              id: requestId,
              status: "PENDING",
              reason: "Nhà có việc",
              staffProfileId: "33333333-3333-3333-3333-333333333333",
              staffName: "BS. Trần Minh Khang",
              staffRole: "DOCTOR",
              startsAt: "2026-12-11T00:00:00Z",
              endsAt: "2026-12-12T00:00:00Z",
              createdAt: "2026-12-10T08:00:00Z",
              resolvedAt: null,
              resolutionNote: null,
              version: 1,
            },
            shifts: [],
            appointments: [
              {
                appointmentId,
                status: "CONFIRMED",
                startsAt: "2026-12-11T01:20:00Z",
                occupiedUntil: "2026-12-11T01:50:00Z",
              },
            ],
            activeCareCount: 0,
            canApprove: true,
          }),
        });
      },
    );

    await page.route(
      `**/api/v1/admin/appointments/${appointmentId}/unavailability-refund-offer`,
      async (route) => {
        await route.fulfill({ status: 204 });
      },
    );

    await page.goto("admin/shift-unavailability-requests");
    await page.getByRole("button", { name: "Cho phép hoàn tiền" }).click();
    await expect(
      page.getByText("Đã gửi thông báo cho phép hoàn tiền đến bệnh nhân."),
    ).toBeVisible();
  });

  test("patient chooses weekday to come for refund (rejects Saturday)", async ({
    page,
  }) => {
    const appointmentId = "22222222-2222-2222-2222-222222222222";
    await mockSession(page, "PATIENT");

    let cancelled = false;
    await page.route(
      `**/api/v1/appointments/${appointmentId}`,
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: appointmentId,
            patientProfileId: "p-1",
            patientName: "Nguyễn Xuân Anh",
            serviceId: "svc-1",
            serviceName: "Khám chuyên khoa Chấn thương Chỉnh hình",
            servicePrice: 3000,
            doctorId: "doc-1",
            doctorDisplayName: "BS. Trần Minh Khang",
            status: cancelled ? "CANCELLED" : "CONFIRMED",
            bookingSource: "PATIENT_PORTAL",
            purpose: "Khám lại",
            startTime: "2099-01-02T01:20:00Z",
            endTime: "2099-01-02T01:50:00Z",
            durationMinutes: 30,
            bufferMinutes: 0,
            occupiedUntil: "2099-01-02T01:50:00Z",
            examFeePaid: true,
            visitId: null,
            sourceVisitId: null,
            doctorUnavailable: !cancelled,
            refundEligible: !cancelled,
          }),
        });
      },
    );

    await page.route(
      `**/api/v1/appointments/${appointmentId}/unavailability-refund`,
      async (route) => {
        cancelled = true;
        await route.fulfill({ status: 204 });
      },
    );

    await page.goto(`portal/appointments/${appointmentId}`);
    await page.getByRole("button", { name: "Hoàn tiền" }).click();
    const refundDialog = page.getByRole("dialog");
    await refundDialog
      .getByRole("button", { name: /Nhận tại phòng khám/ })
      .click();

    // Saturday -> rejected
    await refundDialog.locator('input[type="date"]').fill("2099-01-03");
    await refundDialog
      .getByRole("button", { name: "Xác nhận hoàn tiền" })
      .click();
    await expect(
      refundDialog.getByText(
        "Không thể chọn Thứ 7 hoặc Chủ nhật để đến nhận hoàn tiền.",
      ),
    ).toBeVisible();

    // Monday -> accepted
    await refundDialog.locator('input[type="date"]').fill("2099-01-05");
    await refundDialog
      .getByRole("button", { name: "Xác nhận hoàn tiền" })
      .click();
    await expect(
      page.getByText(
        /Đã xác nhận yêu cầu hoàn tiền\. Vui lòng đến phòng khám vào ngày 05\/01\/2099/,
      ),
    ).toBeVisible();
  });

  test("patient sees unavailability banner and reschedules to another doctor", async ({
    page,
  }) => {
    const appointmentId = "22222222-2222-2222-2222-222222222222";
    const newDoctorId = "44444444-4444-4444-4444-444444444444";

    await mockSession(page, "PATIENT");

    let rescheduled = false;
    await page.route(
      `**/api/v1/appointments/${appointmentId}`,
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: appointmentId,
            patientProfileId: "p-1",
            patientName: "Nguyễn Xuân Anh",
            serviceId: "svc-1",
            serviceName: "Khám chuyên khoa Chấn thương Chỉnh hình",
            servicePrice: 3000,
            doctorId: rescheduled ? newDoctorId : "doc-1",
            doctorDisplayName: rescheduled
              ? "BS. Nguyễn Văn Xuân"
              : "BS. Trần Minh Khang",
            status: "CONFIRMED",
            bookingSource: "PATIENT_PORTAL",
            purpose: "Khám lại",
            startTime: rescheduled
              ? "2099-01-05T02:00:00Z"
              : "2099-01-02T01:20:00Z",
            endTime: rescheduled
              ? "2099-01-05T02:30:00Z"
              : "2099-01-02T01:50:00Z",
            durationMinutes: 30,
            bufferMinutes: 0,
            occupiedUntil: "2099-01-05T02:30:00Z",
            examFeePaid: false,
            visitId: null,
            sourceVisitId: null,
            doctorUnavailable: !rescheduled,
            refundEligible: false,
          }),
        });
      },
    );

    await page.route(
      `**/api/v1/appointments/${appointmentId}/reschedule-availability*`,
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            slots: [
              {
                doctorId: newDoctorId,
                doctorDisplayName: "BS. Nguyễn Văn Xuân",
                startTime: "2099-01-05T02:00:00Z",
              },
            ],
          }),
        });
      },
    );

    await page.route(
      `**/api/v1/appointments/${appointmentId}/reschedule`,
      async (route) => {
        rescheduled = true;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: appointmentId,
            patientProfileId: "p-1",
            patientName: "Nguyễn Xuân Anh",
            serviceId: "svc-1",
            serviceName: "Khám chuyên khoa Chấn thương Chỉnh hình",
            servicePrice: 3000,
            doctorId: newDoctorId,
            doctorDisplayName: "BS. Nguyễn Văn Xuân",
            status: "CONFIRMED",
            bookingSource: "PATIENT_PORTAL",
            purpose: "Khám lại",
            startTime: "2099-01-05T02:00:00Z",
            endTime: "2099-01-05T02:30:00Z",
            durationMinutes: 30,
            bufferMinutes: 0,
            occupiedUntil: "2099-01-05T02:30:00Z",
            examFeePaid: false,
            visitId: null,
            sourceVisitId: null,
            doctorUnavailable: false,
            refundEligible: false,
          }),
        });
      },
    );

    await page.goto(`portal/appointments/${appointmentId}`);
    await expect(
      page.getByRole("button", { name: "Đổi lịch hẹn" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Đổi lịch hẹn" }).click();
    await page
      .getByRole("group", { name: "Giờ khám" })
      .getByRole("button")
      .first()
      .click();
    await page.getByRole("button", { name: /Xác nhận/i }).click();

    await expect(page.getByText("BS. Nguyễn Văn Xuân").first()).toBeVisible();
  });
});
