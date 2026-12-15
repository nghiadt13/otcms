import { expect, test, type Page } from "@playwright/test";

const ARTIFACT_DIR = process.env.A3_SCREENSHOT_DIR || "";

async function snap(page: Page, name: string) {
  if (!ARTIFACT_DIR) return;
  await page.screenshot({
    path: `${ARTIFACT_DIR}/${name}.png`,
    fullPage: true,
  });
}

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
            accountType === "ADMIN" ? "Quản trị viên" : "Nguyễn Văn A",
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
              fullName: "Nguyễn Văn A",
              dateOfBirth: "1990-01-01",
              gender: "MALE",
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
          fullName: "Nguyễn Văn A",
          dateOfBirth: "1990-01-01",
          gender: "MALE",
        },
      });
    if (url.pathname === "/api/v1/me/patient-account")
      return route.fulfill({
        status: 200,
        headers,
        json: {
          accountId: "account-patient-1",
          email: "patient@example.com",
          phone: "0901234567",
          fullName: "Nguyễn Văn A",
          status: "ACTIVE",
        },
      });
    if (url.pathname === "/api/v1/me/announcements")
      return route.fulfill({
        status: 200,
        headers,
        json: { items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 },
      });
    if (url.pathname === "/api/v1/me/notifications/unread-count")
      return route.fulfill({
        status: 200,
        headers,
        json: { unreadCount: accountType === "PATIENT" ? 1 : 0 },
      });
    return route.fallback();
  });
}

test.describe("A3 Fix (Direction 1): Block approval while CHECKED_IN appointment overlaps", () => {
  const requestId = "11111111-1111-1111-1111-111111111111";
  const appointmentId = "22222222-2222-2222-2222-222222222222";

  test("Admin is blocked while CHECKED_IN waits, then cancels & refunds it and can approve", async ({
    page,
  }) => {
    const requestItem = {
      id: requestId,
      status: "PENDING",
      reason: "Có việc đột xuất",
      staffProfileId: "33333333-3333-3333-3333-333333333333",
      staffName: "BS. Trần Minh Khang",
      staffRole: "DOCTOR",
      startsAt: "2026-12-14T01:00:00.000Z",
      endsAt: "2026-12-14T03:00:00.000Z",
      createdAt: "2026-12-14T00:30:00.000Z",
      resolvedAt: null,
      resolutionNote: null,
      version: 0,
    };
    let checkedInCancelled = false;

    await mockSession(page, "ADMIN");

    await page.route(
      `**/api/v1/admin/appointments/${appointmentId}/unavailability-refund-offer`,
      async (route) => {
        const req = route.request();
        const headers = {
          "access-control-allow-origin":
            req.headers().origin || "http://localhost:3000",
          "access-control-allow-credentials": "true",
          "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
          "access-control-allow-headers":
            "authorization,content-type,x-csrf-token",
        };
        if (req.method() === "OPTIONS") {
          return route.fulfill({ status: 204, headers });
        }
        checkedInCancelled = true;
        return route.fulfill({ status: 204, headers });
      },
    );

    await page.route(
      /\/api\/v1\/admin\/shift-unavailability-requests/,
      async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        const headers = {
          "access-control-allow-origin":
            req.headers().origin || "http://localhost:3000",
          "access-control-allow-credentials": "true",
          "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
          "access-control-allow-headers":
            "authorization,content-type,x-csrf-token",
        };
        if (req.method() === "OPTIONS") {
          return route.fulfill({ status: 204, headers });
        }
        if (req.method() === "GET" && url.pathname.endsWith("/counts")) {
          return route.fulfill({
            status: 200,
            headers,
            json: { pending: 1, approved: 0, rejected: 0, withdrawn: 0 },
          });
        }
        if (req.method() === "GET" && url.pathname.endsWith("/impact")) {
          return route.fulfill({
            status: 200,
            headers,
            json: {
              request: requestItem,
              shifts: [
                {
                  id: "shift-1",
                  startsAt: requestItem.startsAt,
                  endsAt: requestItem.endsAt,
                  roomName: "Phòng khám 1",
                },
              ],
              appointments: checkedInCancelled
                ? []
                : [
                    {
                      appointmentId,
                      status: "CHECKED_IN",
                      startsAt: "2026-12-14T01:30:00.000Z",
                      occupiedUntil: "2026-12-14T02:00:00.000Z",
                      patientName: "Nguyễn Thị Xuân",
                      serviceName: "Khám chuyên khoa Chấn thương Chỉnh hình",
                    },
                  ],
              activeCareCount: 0,
              canApprove: checkedInCancelled,
            },
          });
        }
        if (req.method() === "GET") {
          return route.fulfill({
            status: 200,
            headers,
            json: {
              items: [requestItem],
              page: 0,
              size: 20,
              totalItems: 1,
              totalPages: 1,
            },
          });
        }
        return route.continue();
      },
    );

    await page.goto("admin/shift-unavailability-requests");
    await expect(
      page.getByRole("heading", { name: "BS. Trần Minh Khang" }),
    ).toBeVisible();

    await expect(page.getByText("Đã tiếp nhận", { exact: true })).toBeVisible();
    await expect(
      page.getByText(
        "Nguyễn Thị Xuân · Khám chuyên khoa Chấn thương Chỉnh hình",
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Còn bệnh nhân đã tiếp nhận (check-in). Vui lòng chuyển bác sĩ phụ trách và sắp xếp lại khung trực, hoặc cho phép bệnh nhân đổi lịch/hoàn tiền trước khi duyệt.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Duyệt yêu cầu" }),
    ).toBeDisabled();

    await snap(page, "a3-fixed-admin-blocked-checked-in");

    // Admin cho phép bệnh nhân đổi lịch hoặc hoàn tiền khi không có bác sĩ thay thế
    await page.getByRole("button", { name: "Cho phép hoàn tiền" }).click();
    const cancelDialog = page.getByRole("alertdialog");
    await expect(cancelDialog).toBeVisible();
    await cancelDialog
      .getByRole("button", { name: "Cho phép hoàn tiền" })
      .click();

    await expect(
      page.getByRole("button", { name: "Duyệt yêu cầu" }),
    ).toBeEnabled();
  });
});
