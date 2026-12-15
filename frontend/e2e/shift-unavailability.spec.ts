import { expect, test, type Page } from "@playwright/test";

const baseRequest = {
  id: "request-1",
  status: "PENDING",
  reason: "Có việc cá nhân",
  staffProfileId: "profile-1",
  staffName: "Bác sĩ Minh Anh",
  staffRole: "DOCTOR",
  startsAt: "2026-12-14T01:00:00.000Z",
  endsAt: "2026-12-14T03:00:00.000Z",
  createdAt: "2026-12-02T10:00:00.000Z",
  resolvedAt: null,
  resolutionNote: null,
  version: 0,
};

async function mockSession(
  page: Page,
  accountType:
    | "DOCTOR"
    | "ADMIN"
    | "OWNER"
    | "RECEPTIONIST"
    | "IMAGING_TECHNICIAN"
    | "LAB_TECHNICIAN",
) {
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
          accountId: "account-1",
          accountType,
        },
      });
    if (url.pathname === "/api/v1/me")
      return route.fulfill({
        status: 200,
        headers,
        json: {
          id: "account-1",
          kind: "STAFF",
          displayName:
            accountType === "ADMIN"
              ? "Quản trị viên"
              : accountType === "OWNER"
                ? "Chủ phòng khám"
                : accountType === "DOCTOR"
                  ? "Bác sĩ Minh Anh"
                  : "Nhân viên OTCMS",
          role: accountType,
          accountType,
          status: "ACTIVE",
          username: "staff",
          mustChangePassword: false,
        },
      });
    if (url.pathname === "/api/v1/me/notifications/unread-count")
      return route.fulfill({ status: 200, headers, json: { unreadCount: 0 } });
    return route.continue();
  });
}

test("staff submits and withdraws their own shift unavailability request", async ({
  page,
}) => {
  const requests: (typeof baseRequest)[] = [];
  await mockSession(page, "DOCTOR");
  await page.route(
    /\/api\/v1\/me\/shift-unavailability-requests/,
    async (route) => {
      const request = route.request();
      const headers = {
        "access-control-allow-origin": "http://localhost:3000",
        "access-control-allow-credentials": "true",
      };
      if (request.method() === "GET")
        return route.fulfill({
          status: 200,
          headers,
          json: { items: requests },
        });
      if (
        request.method() === "POST" &&
        new URL(request.url()).pathname.endsWith("/withdraw")
      ) {
        requests[0] = { ...requests[0], status: "WITHDRAWN" };
        return route.fulfill({ status: 200, headers, json: requests[0] });
      }
      if (request.method() === "POST") {
        const data = request.postDataJSON() as {
          startsAt: string;
          endsAt: string;
          reason: string;
        };
        requests.unshift({ ...baseRequest, ...data, status: "PENDING" });
        return route.fulfill({ status: 201, headers, json: requests[0] });
      }
      return route.continue();
    },
  );

  await page.goto("doctor/shift-requests");
  await page.getByLabel("Bắt đầu").fill("2026-12-14T08:00");
  await page.getByLabel("Kết thúc").fill("2026-12-14T10:00");
  await page.getByLabel("Lý do").fill("Có việc cá nhân");
  await page.getByRole("button", { name: "Gửi yêu cầu" }).click();

  const requestCard = page.locator("li").filter({ hasText: "Có việc cá nhân" });
  await expect(requestCard).toContainText("Chờ admin duyệt");
  await page.getByRole("button", { name: "Rút yêu cầu" }).click();
  await expect(requestCard).toContainText("Đã rút");
});

test("admin reviews impact and approves an unavailability request", async ({
  page,
}) => {
  let request = { ...baseRequest };
  const requestedPages: string[] = [];
  await mockSession(page, "ADMIN");
  await page.route(
    /\/api\/v1\/admin\/shift-unavailability-requests/,
    async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const headers = {
        "access-control-allow-origin": "http://localhost:3000",
        "access-control-allow-credentials": "true",
      };
      if (req.method() === "GET" && url.pathname.endsWith("/counts"))
        return route.fulfill({
          status: 200,
          headers,
          json: {
            pending: request.status === "PENDING" ? 55 : 0,
            approved: request.status === "APPROVED" ? 1 : 0,
            rejected: 0,
            withdrawn: 0,
          },
        });
      if (req.method() === "GET" && url.pathname.endsWith("/impact"))
        return route.fulfill({
          status: 200,
          headers,
          json: {
            request,
            shifts: [
              {
                id: "shift-1",
                startsAt: request.startsAt,
                endsAt: request.endsAt,
                roomName: "Phòng khám 1",
              },
            ],
            appointments: [],
            activeCareCount: 0,
            canApprove: true,
          },
        });
      if (req.method() === "GET")
        requestedPages.push(url.searchParams.get("page") ?? "");
      if (req.method() === "GET")
        return route.fulfill({
          status: 200,
          headers,
          json: {
            items: request.status === "PENDING" ? [request] : [],
            page: Number(url.searchParams.get("page") ?? "0"),
            size: 20,
            totalItems: request.status === "PENDING" ? 55 : 0,
            totalPages: request.status === "PENDING" ? 3 : 0,
          },
        });
      if (req.method() === "POST") {
        request = {
          ...request,
          status: "APPROVED",
          resolutionNote: req.postDataJSON().note,
        };
        return route.fulfill({ status: 200, headers, json: request });
      }
      return route.continue();
    },
  );

  await page.goto("admin/shift-unavailability-requests");
  await expect(
    page.getByRole("heading", { name: "Bác sĩ Minh Anh" }),
  ).toBeVisible();
  await expect(page.getByText("Ca làm việc bị ảnh hưởng")).toBeVisible();
  await expect(page.getByText("Phòng khám 1")).toBeVisible();
  await expect(page.getByText("Trang 1/3")).toBeVisible();
  await page.waitForTimeout(350);
  await page.getByRole("button", { name: "Sau" }).click();
  await expect(page.getByText("Trang 2/3")).toBeVisible();
  await expect.poll(() => requestedPages).toContain("1");
  await page.getByRole("button", { name: "Trước" }).click();
  await expect(page.getByText("Trang 1/3")).toBeVisible();
  await page.getByRole("button", { name: "Duyệt yêu cầu" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Duyệt yêu cầu" })
    .click();

  await expect(
    page.getByText(
      "Không có yêu cầu nào đang chờ duyệt. Yêu cầu mới của nhân viên sẽ xuất hiện ở đây.",
    ),
  ).toBeVisible();
});

test("admin can open the live appointment list from an impact entry", async ({
  page,
}) => {
  await mockSession(page, "ADMIN");
  await page.route(
    /\/api\/v1\/admin\/shift-unavailability-requests/,
    async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const headers = {
        "access-control-allow-origin": "http://localhost:3000",
        "access-control-allow-credentials": "true",
      };
      if (req.method() === "GET" && url.pathname.endsWith("/counts"))
        return route.fulfill({
          status: 200,
          headers,
          json: { pending: 1, approved: 0, rejected: 0, withdrawn: 0 },
        });
      if (req.method() === "GET" && url.pathname.endsWith("/impact"))
        return route.fulfill({
          status: 200,
          headers,
          json: {
            request: baseRequest,
            shifts: [],
            appointments: [
              {
                appointmentId: "appointment-12345678",
                status: "CONFIRMED",
                startsAt: "2026-12-14T01:30:00.000Z",
                occupiedUntil: "2026-12-14T02:00:00.000Z",
              },
            ],
            activeCareCount: 0,
            canApprove: false,
          },
        });
      if (req.method() === "GET")
        return route.fulfill({
          status: 200,
          headers,
          json: {
            items: [baseRequest],
            page: 0,
            size: 20,
            totalItems: 1,
            totalPages: 1,
          },
        });
      return route.continue();
    },
  );

  await page.goto("admin/shift-unavailability-requests");
  const link = page.getByRole("link", { name: "Mở lịch hẹn" });
  await expect(link).toHaveAttribute(
    "href",
    "/otcms/admin/appointments?from=2026-12-14&to=2026-12-14&doctorId=profile-1",
  );
  await expect(page.getByText("Đã xác nhận")).toBeVisible();
});

const shiftNotificationSurfaces = [
  {
    accountType: "DOCTOR",
    path: "doctor/notifications",
    href: "/otcms/doctor/shift-requests",
  },
  {
    accountType: "ADMIN",
    path: "admin/notifications",
    href: "/otcms/admin/shift-unavailability-requests",
  },
  {
    accountType: "OWNER",
    path: "owner/notifications",
    href: "/otcms/owner/shift-unavailability-requests",
  },
  {
    accountType: "RECEPTIONIST",
    path: "reception/notifications",
    href: "/otcms/reception/shift-requests",
  },
  {
    accountType: "IMAGING_TECHNICIAN",
    path: "imaging/notifications",
    href: "/otcms/imaging/shift-requests",
  },
  {
    accountType: "LAB_TECHNICIAN",
    path: "laboratory?view=notifications",
    href: "/otcms/laboratory/shift-requests",
  },
] as const;

for (const surface of shiftNotificationSurfaces) {
  test(`${surface.accountType.toLowerCase()} can open a shift request from their notification inbox`, async ({
    page,
  }) => {
    await mockSession(page, surface.accountType);
    await page.route(/\/api\/v1\/me\/notifications/, async (route) => {
      const request = route.request();
      const headers = {
        "access-control-allow-origin": "http://localhost:3000",
        "access-control-allow-credentials": "true",
      };
      const url = new URL(request.url());
      if (url.pathname.endsWith("/unread-count"))
        return route.fulfill({
          status: 200,
          headers,
          json: { unreadCount: 1 },
        });
      return route.fulfill({
        status: 200,
        headers,
        json: {
          items: [
            {
              id: "notification-1",
              title: "Yêu cầu báo bận đã được duyệt",
              content: "Yêu cầu báo bận của bạn đã được duyệt.",
              createdAt: "2026-12-02T10:00:00+07:00",
              read: false,
              relatedRecord: {
                kind: "SHIFT_REQUEST",
                id: "request-1",
                available: true,
              },
              allowedActions: ["markRead"],
            },
          ],
          page: 0,
          size: 20,
          totalItems: 1,
          totalPages: 1,
        },
      });
    });

    await page.goto(surface.path);
    await page
      .getByRole("button", { name: "Yêu cầu báo bận đã được duyệt" })
      .click();
    const openLink = page.getByRole("link", { name: "Mở" });
    await expect(openLink).toBeVisible();
    await expect(openLink).toHaveAttribute("href", surface.href);
  });
}

test("owner can open a refund request from their notification inbox", async ({
  page,
}) => {
  await mockSession(page, "OWNER");
  await page.route(/\/api\/v1\/me\/notifications/, async (route) => {
    const request = route.request();
    const headers = {
      "access-control-allow-origin": "http://localhost:3000",
      "access-control-allow-credentials": "true",
    };
    if (new URL(request.url()).pathname.endsWith("/unread-count"))
      return route.fulfill({ status: 200, headers, json: { unreadCount: 1 } });
    return route.fulfill({
      status: 200,
      headers,
      json: {
        items: [
          {
            id: "notification-refund-1",
            title: "Yêu cầu hoàn tiền đã được duyệt",
            content: "Yêu cầu hoàn tiền của bạn đã được duyệt.",
            createdAt: "2026-12-02T10:00:00+07:00",
            read: false,
            relatedRecord: {
              kind: "REFUND_REQUEST",
              id: "refund-request-1",
              available: true,
            },
            allowedActions: ["markRead"],
          },
        ],
        page: 0,
        size: 20,
        totalItems: 1,
        totalPages: 1,
      },
    });
  });

  await page.goto("owner/notifications");
  await page
    .getByRole("button", { name: "Yêu cầu hoàn tiền đã được duyệt" })
    .click();
  await expect(page.getByRole("link", { name: "Mở" })).toHaveAttribute(
    "href",
    "/otcms/owner/refunds",
  );
});

test("admin rejects a pending unavailability request with a mandatory reason and both admin and staff see REJECTED status", async ({
  browser,
}) => {
  let request: Omit<typeof baseRequest, "resolvedAt" | "resolutionNote"> & {
    resolvedAt: string | null;
    resolutionNote: string | null;
  } = { ...baseRequest };
  const rejectionReason =
    "Ngày này đã có nhiều bác sĩ nghỉ, vui lòng chọn ngày khác.";

  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await mockSession(admin, "ADMIN");
  await admin.route(
    /\/api\/v1\/admin\/shift-unavailability-requests/,
    async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const headers = {
        "access-control-allow-origin": "http://localhost:3000",
        "access-control-allow-credentials": "true",
      };
      if (req.method() === "GET" && url.pathname.endsWith("/counts"))
        return route.fulfill({
          status: 200,
          headers,
          json: {
            pending: request.status === "PENDING" ? 1 : 0,
            approved: 0,
            rejected: request.status === "REJECTED" ? 1 : 0,
            withdrawn: 0,
          },
        });
      if (req.method() === "GET" && url.pathname.endsWith("/counts"))
        return route.fulfill({
          status: 200,
          headers,
          json: {
            pending: request.status === "PENDING" ? 55 : 0,
            approved: request.status === "APPROVED" ? 1 : 0,
            rejected: 0,
            withdrawn: 0,
          },
        });
      if (req.method() === "GET" && url.pathname.endsWith("/impact"))
        return route.fulfill({
          status: 200,
          headers,
          json: {
            request,
            shifts: [
              {
                id: "shift-1",
                startsAt: request.startsAt,
                endsAt: request.endsAt,
                roomName: "Phòng khám 1",
              },
            ],
            appointments: [],
            activeCareCount: 0,
            canApprove: true,
          },
        });
      if (req.method() === "GET") {
        const wantedStatus = url.searchParams.get("status") ?? "PENDING";
        const items = request.status === wantedStatus ? [request] : [];
        return route.fulfill({
          status: 200,
          headers,
          json: {
            items,
            page: 0,
            size: 20,
            totalItems: items.length,
            totalPages: items.length ? 1 : 0,
          },
        });
      }
      if (req.method() === "POST" && url.pathname.endsWith("/decision")) {
        expect(url.searchParams.get("decision")).toBe("REJECT");
        const body = req.postDataJSON() as { version: number; note: string };
        request = {
          ...request,
          status: "REJECTED",
          resolutionNote: body.note,
          resolvedAt: "2026-12-02T11:00:00.000Z",
          version: request.version + 1,
        };
        return route.fulfill({ status: 200, headers, json: request });
      }
      return route.continue();
    },
  );

  await admin.goto("admin/shift-unavailability-requests");
  await expect(admin.getByText("Bác sĩ Minh Anh").first()).toBeVisible();
  await expect(admin.getByText("Phòng khám 1")).toBeVisible();

  await admin.getByRole("button", { name: "Từ chối" }).click();
  const submitReject = admin.getByRole("button", { name: "Gửi từ chối" });
  await expect(submitReject).toBeDisabled();
  await admin.getByLabel(/Lý do từ chối/).fill(rejectionReason);
  await expect(submitReject).toBeEnabled();
  await submitReject.click();

  await expect(
    admin.getByText(
      "Không có yêu cầu nào đang chờ duyệt. Yêu cầu mới của nhân viên sẽ xuất hiện ở đây.",
    ),
  ).toBeVisible();

  await admin.getByRole("tab", { name: /Đã từ chối/ }).click();
  const detail = admin.getByRole("region", { name: "Chi tiết yêu cầu" });
  await expect(detail.getByText("Bác sĩ Minh Anh")).toBeVisible();
  await expect(detail.getByText("Đã từ chối")).toBeVisible();
  await expect(
    detail.getByText(`Ghi chú xử lý: ${rejectionReason}`),
  ).toBeVisible();
  await expect(detail.getByRole("button", { name: "Từ chối" })).toHaveCount(0);
  await expect(
    detail.getByRole("button", { name: "Duyệt yêu cầu" }),
  ).toHaveCount(0);

  const staffContext = await browser.newContext();
  const staff = await staffContext.newPage();
  await mockSession(staff, "DOCTOR");
  await staff.route(
    /\/api\/v1\/me\/shift-unavailability-requests/,
    async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const headers = {
        "access-control-allow-origin": "http://localhost:3000",
        "access-control-allow-credentials": "true",
      };
      if (req.method() === "GET") {
        const wantedStatus = url.searchParams.get("status");
        const items =
          !wantedStatus || wantedStatus === request.status ? [request] : [];
        return route.fulfill({
          status: 200,
          headers,
          json: {
            items,
            page: 0,
            size: 5,
            totalItems: items.length,
            totalPages: items.length ? 1 : 0,
            counts: {
              pending: 0,
              approved: 0,
              rejected: 1,
              withdrawn: 0,
            },
          },
        });
      }
      return route.continue();
    },
  );

  await staff.goto("doctor/shift-requests");
  await expect(
    staff.locator("li").filter({ hasText: "Có việc cá nhân" }),
  ).toContainText("Đã từ chối");
  await expect(staff.getByText(`Phản hồi: ${rejectionReason}`)).toBeVisible();
  await expect(staff.getByRole("button", { name: "Rút yêu cầu" })).toHaveCount(
    0,
  );

  await staff.getByRole("tab", { name: /Đã từ chối/ }).click();
  await expect(
    staff.locator("li").filter({ hasText: "Có việc cá nhân" }),
  ).toContainText("Đã từ chối");
  await expect(staff.getByText(`Phản hồi: ${rejectionReason}`)).toBeVisible();
});

test("staff form blocks invalid time range or blank reason and admin filters requests by role and search query", async ({
  browser,
}) => {
  // (a) Staff form validation blocks blank reason and endsAt <= startsAt without calling POST.
  let postCalls = 0;
  const staffContext = await browser.newContext();
  const staff = await staffContext.newPage();
  await mockSession(staff, "DOCTOR");
  await staff.route(
    /\/api\/v1\/me\/shift-unavailability-requests/,
    async (route) => {
      const req = route.request();
      const headers = {
        "access-control-allow-origin": "http://localhost:3000",
        "access-control-allow-credentials": "true",
      };
      if (req.method() === "POST") {
        postCalls += 1;
        return route.fulfill({ status: 201, headers, json: baseRequest });
      }
      return route.fulfill({
        status: 200,
        headers,
        json: { items: [], page: 0, size: 5, totalItems: 0, totalPages: 0 },
      });
    },
  );

  await staff.goto("doctor/shift-requests");
  await staff.getByLabel("Bắt đầu").fill("2026-12-14T08:00");
  await staff.getByLabel("Kết thúc").fill("2026-12-14T10:00");
  await staff.getByLabel("Lý do").fill("   ");
  await staff.getByRole("button", { name: "Gửi yêu cầu" }).click();
  await expect(
    staff.getByText("Hãy nhập đủ thời gian bắt đầu, kết thúc và lý do."),
  ).toBeVisible();
  expect(postCalls).toBe(0);

  await staff.getByLabel("Bắt đầu").fill("2026-12-14T10:00");
  await staff.getByLabel("Kết thúc").fill("2026-12-14T08:00");
  await staff.getByLabel("Lý do").fill("Khám sức khỏe");
  await staff.getByRole("button", { name: "Gửi yêu cầu" }).click();
  await expect(
    staff.getByText("Thời gian kết thúc phải sau thời gian bắt đầu."),
  ).toBeVisible();
  expect(postCalls).toBe(0);

  // (b) Admin filters pending requests by role (LAB_TECHNICIAN) and search query (q=...).
  const allRequests = [
    {
      ...baseRequest,
      id: "req-doc",
      staffProfileId: "profile-doc",
      staffName: "BS. Trần Minh Khang",
      staffRole: "DOCTOR",
    },
    {
      ...baseRequest,
      id: "req-lab",
      staffProfileId: "profile-lab",
      staffName: "KTV Lê Thị Hoa",
      staffRole: "LAB_TECHNICIAN",
    },
  ];
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await mockSession(admin, "ADMIN");
  await admin.route(
    /\/api\/v1\/admin\/shift-unavailability-requests/,
    async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const headers = {
        "access-control-allow-origin": "http://localhost:3000",
        "access-control-allow-credentials": "true",
      };
      if (req.method() === "GET" && url.pathname.endsWith("/counts")) {
        return route.fulfill({
          status: 200,
          headers,
          json: {
            pending: allRequests.length,
            approved: 0,
            rejected: 0,
            withdrawn: 0,
          },
        });
      }
      if (req.method() === "GET" && url.pathname.endsWith("/impact")) {
        const id = url.pathname.split("/").slice(-2, -1)[0];
        const found =
          allRequests.find((item) => item.id === id) ?? allRequests[0];
        return route.fulfill({
          status: 200,
          headers,
          json: {
            request: found,
            shifts: [],
            appointments: [],
            activeCareCount: 0,
            canApprove: true,
          },
        });
      }
      if (req.method() === "GET") {
        const roleFilter = url.searchParams.get("role") ?? "";
        const qFilter = (url.searchParams.get("q") ?? "").toLowerCase();
        const filtered = allRequests.filter(
          (item) =>
            (!roleFilter || item.staffRole === roleFilter) &&
            (!qFilter || item.staffName.toLowerCase().includes(qFilter)),
        );
        return route.fulfill({
          status: 200,
          headers,
          json: {
            items: filtered,
            page: 0,
            size: 20,
            totalItems: filtered.length,
            totalPages: filtered.length ? 1 : 0,
          },
        });
      }
      return route.continue();
    },
  );

  await admin.goto("admin/shift-unavailability-requests");
  const listSection = admin.getByRole("region", { name: "Danh sách yêu cầu" });
  await expect(listSection.getByText("BS. Trần Minh Khang")).toBeVisible();
  await expect(listSection.getByText("KTV Lê Thị Hoa")).toBeVisible();

  await admin.getByLabel("Lọc theo vai trò").selectOption("LAB_TECHNICIAN");
  await expect(listSection.getByText("KTV Lê Thị Hoa")).toBeVisible();
  await expect(listSection.getByText("BS. Trần Minh Khang")).toHaveCount(0);

  const searchInput = admin.getByLabel("Tìm yêu cầu theo tên nhân viên");
  await searchInput.fill("Không tồn tại");
  await expect(
    admin.getByText(
      "Không có yêu cầu nào khớp bộ lọc. Hãy bỏ bớt từ khóa hoặc vai trò.",
    ),
  ).toBeVisible();

  await searchInput.fill("Hoa");
  await expect(
    admin.getByRole("heading", { name: "KTV Lê Thị Hoa" }),
  ).toBeVisible();
});
