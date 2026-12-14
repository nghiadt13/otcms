import { expect, test, type Page } from "@playwright/test";

const TODAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
}).format(new Date());

function corsHeaders(origin?: string) {
  return {
    "access-control-allow-origin": origin || "http://localhost:3000",
    "access-control-allow-credentials": "true",
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers":
      "authorization,content-type,x-csrf-token,idempotency-key",
  };
}

type MockTicket = {
  entryId: string;
  clinicDate: string;
  queueNumber: number;
  kind: "WALK_IN" | "UNPAID_APPOINTMENT" | "CASH_CLINICAL_ORDER";
  status: "WAITING" | "CALLED" | "ABSENT" | "LEFT_RECEPTION";
  displayName: string | null;
  phone: string | null;
  serviceType:
    | "BOOKING"
    | "APPOINTMENT_PAYMENT"
    | "CLINICAL_ORDER_PAYMENT"
    | null;
  visitId: string | null;
  appointmentId: string | null;
  serviceOrderRoundId: string | null;
  ticketToken: string | null;
  arrivedAt: string;
  calledAt: string | null;
  absentAt: string | null;
  leftAt: string | null;
  exitReason: string | null;
};

function createMockTickets(): MockTicket[] {
  return [
    {
      entryId: "tkt-walkin-1",
      clinicDate: TODAY,
      queueNumber: 1,
      kind: "WALK_IN",
      status: "WAITING",
      displayName: "Nguyễn Văn Walk-in",
      phone: "0901234567",
      serviceType: "BOOKING",
      visitId: null,
      appointmentId: null,
      serviceOrderRoundId: null,
      ticketToken: "tok-walkin-1",
      arrivedAt: `${TODAY}T08:00:00+07:00`,
      calledAt: null,
      absentAt: null,
      leftAt: null,
      exitReason: null,
    },
    {
      entryId: "tkt-appt-2",
      clinicDate: TODAY,
      queueNumber: 2,
      kind: "UNPAID_APPOINTMENT",
      status: "WAITING",
      displayName: "Trần Thị Đặt Lịch",
      phone: null,
      serviceType: "APPOINTMENT_PAYMENT",
      visitId: null,
      appointmentId: "apt-unpaid-2",
      serviceOrderRoundId: null,
      ticketToken: null,
      arrivedAt: `${TODAY}T08:05:00+07:00`,
      calledAt: null,
      absentAt: null,
      leftAt: null,
      exitReason: null,
    },
    {
      entryId: "tkt-cash-3",
      clinicDate: TODAY,
      queueNumber: 3,
      kind: "CASH_CLINICAL_ORDER",
      status: "WAITING",
      displayName: null,
      phone: null,
      serviceType: "CLINICAL_ORDER_PAYMENT",
      visitId: "visit-cash-3",
      appointmentId: null,
      serviceOrderRoundId: "round-cash-3",
      ticketToken: null,
      arrivedAt: `${TODAY}T08:10:00+07:00`,
      calledAt: null,
      absentAt: null,
      leftAt: null,
      exitReason: null,
    },
  ];
}

async function setupPublicWalkInApi(page: Page) {
  let issuedTicket: MockTicket | null = null;

  await page.route(/\/api\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = corsHeaders(request.headers().origin);
    const respond = (json: unknown, status = 200) =>
      route.fulfill({ status, headers, json });

    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers });
    }
    if (
      url.pathname === "/api/v1/public/counter-queue/walk-in" &&
      request.method() === "POST"
    ) {
      const body = request.postDataJSON() as {
        proof?: string;
        displayName?: string | null;
        phone?: string | null;
        serviceType?:
          | "BOOKING"
          | "APPOINTMENT_PAYMENT"
          | "CLINICAL_ORDER_PAYMENT"
          | null;
      };
      issuedTicket = {
        entryId: "tkt-public-1",
        clinicDate: TODAY,
        queueNumber: 1,
        kind: "WALK_IN",
        status: "WAITING",
        displayName: body.displayName || null,
        phone: body.phone || null,
        serviceType: body.serviceType ?? null,
        visitId: null,
        appointmentId: null,
        serviceOrderRoundId: null,
        ticketToken: "tok-public-1",
        arrivedAt: `${TODAY}T08:00:00+07:00`,
        calledAt: null,
        absentAt: null,
        leftAt: null,
        exitReason: null,
      };
      return respond(
        {
          entryId: issuedTicket.entryId,
          clinicDate: issuedTicket.clinicDate,
          queueNumber: issuedTicket.queueNumber,
          displayName: issuedTicket.displayName,
          phone: issuedTicket.phone,
          serviceType: issuedTicket.serviceType,
          status: issuedTicket.status,
          ticketToken: issuedTicket.ticketToken,
          aheadCount: 0,
          arrivedAt: issuedTicket.arrivedAt,
          calledAt: null,
        },
        201,
      );
    }
    if (
      url.pathname === "/api/v1/public/counter-queue/tickets/tok-public-1" &&
      request.method() === "GET"
    ) {
      return respond({
        entryId: issuedTicket?.entryId ?? "tkt-public-1",
        clinicDate: TODAY,
        queueNumber: issuedTicket?.queueNumber ?? 1,
        displayName: issuedTicket?.displayName ?? "Nguyễn Văn Walk-in",
        phone: issuedTicket?.phone ?? "0901234567",
        serviceType: issuedTicket?.serviceType ?? "BOOKING",
        status: issuedTicket?.status ?? "WAITING",
        ticketToken: "tok-public-1",
        aheadCount: 0,
        arrivedAt: `${TODAY}T08:00:00+07:00`,
        calledAt: null,
      });
    }
    return respond({ message: "Not mocked in test" }, 404);
  });
}

async function setupReceptionApi(page: Page, tickets: MockTicket[]) {
  let nextSeq = 4;

  await page.addInitScript(() => {
    localStorage.setItem("otcms.auth.hasSession", "1");
  });

  await page.route(/\/api\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = corsHeaders(request.headers().origin);
    const respond = (json: unknown, status = 200) =>
      route.fulfill({ status, headers, json });

    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers });
    }
    if (url.pathname === "/api/auth/csrf") {
      return respond({ csrfToken: "e2e-csrf" });
    }
    if (url.pathname === "/api/auth/refresh") {
      return respond({
        accessToken: "e2e-rec-token",
        expiresIn: 3600,
        accountId: "rec-acc-1",
        accountType: "RECEPTIONIST",
      });
    }
    if (url.pathname === "/api/v1/me") {
      return respond({
        id: "rec-acc-1",
        kind: "STAFF",
        displayName: "Lễ tân Nguyên",
        role: "RECEPTIONIST",
        accountType: "RECEPTIONIST",
        status: "ACTIVE",
        username: "reception1",
        mustChangePassword: false,
      });
    }
    if (url.pathname.includes("/notifications")) {
      return respond({ items: [], unreadCount: 0, total: 0 });
    }
    if (url.pathname === "/api/v1/reception/counter-claims") {
      return respond({
        currentAccountId: "rec-acc-1",
        assignedCounterLabel: "Quầy lễ tân 02",
        claims: [],
        onActiveShift: true,
      });
    }
    if (url.pathname === "/api/v1/appointments") {
      return respond({
        items: [
          {
            id: "apt-unpaid-2",
            patientProfileId: "pat-2",
            patientCode: "BN-000202",
            patientName: "Trần Thị Đặt Lịch",
            doctorDisplayName: "BS. Trần Minh Khang",
            status: "CONFIRMED",
            examFeePaid: false,
            startTime: `${TODAY}T08:30:00+07:00`,
            endTime: `${TODAY}T09:00:00+07:00`,
          },
          {
            id: "apt-unarrived-99",
            patientProfileId: "pat-99",
            patientCode: "BN-000999",
            patientName: "Phạm Chưa Quét QR",
            doctorDisplayName: "BS. Trần Minh Khang",
            status: "CONFIRMED",
            examFeePaid: false,
            startTime: `${TODAY}T09:00:00+07:00`,
            endTime: `${TODAY}T09:30:00+07:00`,
          },
        ],
        page: 0,
        size: 100,
        total: 2,
      });
    }
    if (url.pathname === "/api/v1/appointment-arrivals") {
      return respond({
        items: [
          {
            appointmentId: "apt-unpaid-2",
            arrivedAt: `${TODAY}T08:05:00+07:00`,
            source: "RECEPTIONIST",
          },
        ],
        page: 0,
        size: 100,
        total: 1,
      });
    }
    if (url.pathname === "/api/v1/reception/clinical-ordering-rounds") {
      return respond({
        items: [
          {
            roundId: "round-cash-3",
            visitId: "visit-cash-3",
            patientProfileId: "pat-3",
            patientName: "Lê Minh Chỉ Định",
            roundNumber: 1,
            cashCounterQueuedAt: `${TODAY}T08:10:00+07:00`,
            orders: [
              {
                orderId: "ord-3",
                serviceName: "Chụp X-quang khớp gối",
                orderStatus: "ORDERED",
                paymentStatus: "PENDING_PAYMENT",
                priceSnapshot: 250_000,
              },
            ],
          },
        ],
        page: 0,
        size: 50,
        total: 1,
      });
    }
    if (url.pathname === "/api/v1/arrival-proofs/current") {
      return respond({
        proof: "v1.k1.demo.1797188000.1797188300.00000000-0000-4000-8000-000000000001.sig",
        issuedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
        refreshAfterSeconds: 60,
      });
    }
    if (
      url.pathname === "/api/v1/reception/counter-queue" &&
      request.method() === "GET"
    ) {
      const page = Number(url.searchParams.get("page") ?? "0");
      const size = Number(url.searchParams.get("size") ?? "5");
      const paged = tickets.slice(page * size, (page + 1) * size);
      return respond({
        clinicDate: TODAY,
        items: paged,
        page,
        size,
        totalElements: tickets.length,
        totalPages: Math.max(1, Math.ceil(tickets.length / size)),
      });
    }
    if (
      url.pathname === "/api/v1/reception/counter-queue/walk-in" &&
      request.method() === "POST"
    ) {
      const body = request.postDataJSON() as {
        displayName?: string | null;
        phone?: string | null;
        serviceType?:
          | "BOOKING"
          | "APPOINTMENT_PAYMENT"
          | "CLINICAL_ORDER_PAYMENT"
          | null;
      };
      const created: MockTicket = {
        entryId: `tkt-manual-${nextSeq}`,
        clinicDate: TODAY,
        queueNumber: nextSeq++,
        kind: "WALK_IN",
        status: "WAITING",
        displayName: body.displayName || null,
        phone: body.phone || null,
        serviceType: body.serviceType ?? null,
        visitId: null,
        appointmentId: null,
        serviceOrderRoundId: null,
        ticketToken: null,
        arrivedAt: `${TODAY}T08:15:00+07:00`,
        calledAt: null,
        absentAt: null,
        leftAt: null,
        exitReason: null,
      };
      tickets.push(created);
      return respond(created, 201);
    }
    const absentMatch = url.pathname.match(
      /^\/api\/v1\/reception\/counter-queue\/([^/]+)\/absent$/,
    );
    if (absentMatch && request.method() === "POST") {
      const ticket = tickets.find((t) => t.entryId === absentMatch[1]);
      if (ticket) {
        ticket.status = "ABSENT";
        ticket.absentAt = new Date().toISOString();
      }
      return respond(ticket ?? {}, ticket ? 200 : 404);
    }
    const recallMatch = url.pathname.match(
      /^\/api\/v1\/reception\/counter-queue\/([^/]+)\/recall$/,
    );
    if (recallMatch && request.method() === "POST") {
      const ticket = tickets.find((t) => t.entryId === recallMatch[1]);
      if (ticket) {
        ticket.status = "WAITING";
      }
      return respond(ticket ?? {}, ticket ? 200 : 404);
    }
    return respond({ items: [], total: 0 });
  });
}

test.describe("Unified reception counter queue (plain numbers 1, 2, 3...)", () => {
  test("Public walk-in QR page issues ticket 1 without login and persists across reload", async ({
    page,
  }) => {
    await setupPublicWalkInApi(page);

    await page.goto("walk-in?proof=demo-hmac-proof");
    await expect(
      page.getByRole("heading", { name: "Lấy số thứ tự khám bệnh" }),
    ).toBeVisible();

    await page.getByLabel(/Họ và tên/).fill("Nguyễn Văn Walk-in");
    await page.getByLabel(/Số điện thoại/).fill("0901234567");
    await page.getByLabel("Loại dịch vụ").selectOption("APPOINTMENT_PAYMENT");
    await page.getByRole("button", { name: "Lấy số thứ tự" }).click();

    await expect(page.getByText("Số thứ tự của bạn")).toBeVisible();
    await expect(page.getByText("1", { exact: true })).toBeVisible();
    await expect(page.getByText("Nguyễn Văn Walk-in")).toBeVisible();
    await expect(page.getByText("SĐT: 0901234567")).toBeVisible();
    await expect(page.getByText("Thanh toán lịch hẹn")).toBeVisible();
    await expect(page.getByText("Đang chờ gọi")).toBeVisible();

    // Refresh should restore ticket 1 from localStorage without issuing a duplicate.
    await page.reload();
    await expect(page.getByText("Số thứ tự của bạn")).toBeVisible();
    await expect(page.getByText("1", { exact: true })).toBeVisible();
    await expect(page.getByText("SĐT: 0901234567")).toBeVisible();
    await expect(page.getByText("Thanh toán lịch hẹn")).toBeVisible();
  });

  test("Intake screen merges Walk-in, Unpaid Booking, and Cash Clinical Order with fixed numbers, manual walk-in, absent/recall, and QR modal", async ({
    page,
  }) => {
    const tickets = createMockTickets();
    await setupReceptionApi(page, tickets);

    await page.goto("reception");
    await expect(
      page.getByRole("heading", { name: "Tiếp nhận bệnh nhân" }),
    ).toBeVisible();

    const rows = page.locator("tbody tr");
    await expect(rows).toHaveCount(3);
    await expect(page.getByText("Phạm Chưa Quét QR")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Chưa quét QR/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Chờ quét QR/ })).toHaveCount(0);
    await expect(rows.nth(0).locator("td").first()).toHaveText("1");
    await expect(rows.nth(0)).toContainText("Khách vãng lai");
    await expect(rows.nth(0)).toContainText("Nguyễn Văn Walk-in");
    await expect(rows.nth(0)).toContainText("Đặt lịch khám");
    await expect(rows.nth(0)).toContainText("0901234567");
    await expect(rows.nth(0)).toContainText("Đang chờ gọi");

    await expect(rows.nth(1).locator("td").first()).toHaveText("2");
    await expect(rows.nth(1)).toContainText("Đặt lịch khám");
    await expect(rows.nth(1)).toContainText("Trần Thị Đặt Lịch");
    await expect(rows.nth(1)).toContainText("Đang chờ gọi");

    await expect(rows.nth(2).locator("td").first()).toHaveText("3");
    await expect(rows.nth(2)).toContainText("Chỉ định tiền mặt");
    await expect(rows.nth(2)).toContainText("Lê Minh Chỉ Định");
    await expect(rows.nth(2)).toContainText("Đang chờ gọi");

    // Manual walk-in ticket button assigns number 4.
    await page.getByRole("button", { name: "Cấp số Walk-in" }).click();
    await page.getByLabel(/Họ và tên/).fill("Bác Hùng");
    await page.getByLabel(/Số điện thoại/).fill("0988777666");
    await page.getByLabel("Loại dịch vụ").selectOption("CLINICAL_ORDER_PAYMENT");
    await page.getByRole("button", { name: "Cấp số", exact: true }).click();
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(3).locator("td").first()).toHaveText("4");
    await expect(rows.nth(3)).toContainText("Bác Hùng");
    await expect(rows.nth(3)).toContainText("Thanh toán chỉ định");
    await expect(rows.nth(3)).toContainText("0988777666");

    // Absent -> Recall keeps number 1 intact.
    await rows.nth(0).getByRole("button", { name: "Vắng mặt" }).click();
    await expect(rows.nth(0)).toContainText("Vắng mặt");
    await rows.nth(0).getByRole("button", { name: "Gọi lại" }).click();
    await expect(rows.nth(0)).toContainText("Đang chờ gọi");
    await expect(rows.nth(0).locator("td").first()).toHaveText("1");

    // Single unified QR modal (auto-routes based on whether scanned by camera or inside logged-in appointment).
    await page.getByRole("button", { name: "QR Check-in / Walk-in" }).click();
    await expect(
      page.getByRole("heading", { name: "Check-in / Lấy số thứ tự" }),
    ).toBeVisible();
    await expect(page.getByText("Chưa đăng nhập (Walk-in):")).toBeVisible();
    await expect(page.getByText("Đã đặt lịch:")).toBeVisible();
    await expect(page.getByRole("dialog").locator("svg[role='img']")).toBeVisible();
  });
});
