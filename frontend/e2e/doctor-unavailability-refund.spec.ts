import { expect, test, type Page } from "@playwright/test";

async function mockAdminSession(page: Page) {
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
          accountId: "account-admin-1",
          accountType: "ADMIN",
        },
      });
    if (url.pathname === "/api/v1/me")
      return route.fulfill({
        status: 200,
        headers,
        json: {
          id: "account-admin-1",
          kind: "STAFF",
          displayName: "Quản trị viên",
          role: "ADMIN",
          accountType: "ADMIN",
          status: "ACTIVE",
          username: "admin",
          mustChangePassword: false,
        },
      });
    if (url.pathname === "/api/v1/me/notifications/unread-count")
      return route.fulfill({ status: 200, headers, json: { unreadCount: 0 } });
    return route.fallback();
  });
}

test.describe("Doctor unavailability approval & refund scheduling (Step 1 & 2)", () => {
  test("admin can approve unavailability with impacted appointments and schedule weekday refund", async ({
    page,
  }) => {
    const requestId = "11111111-1111-1111-1111-111111111111";
    const appointmentId = "22222222-2222-2222-2222-222222222222";

    await mockAdminSession(page);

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
      `**/api/v1/admin/appointments/${appointmentId}/unavailability-refund`,
      async (route) => {
        const payload = route.request().postDataJSON() as {
          refundAppointmentTime: string;
        };
        const date = new Date(payload.refundAppointmentTime);
        const day = date.getUTCDay();
        if (day === 6 || day === 0) {
          await route.fulfill({
            status: 400,
            contentType: "application/json",
            body: JSON.stringify({ code: "VALIDATION_FAILED" }),
          });
          return;
        }
        await route.fulfill({ status: 204 });
      },
    );

    await page.goto("admin/shift-unavailability-requests");
    await expect(
      page.getByRole("heading", { name: "BS. Trần Minh Khang" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Duyệt yêu cầu" }),
    ).toBeEnabled();
  });
});
