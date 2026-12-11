import { expect, test, type Page } from "@playwright/test";

const TODAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
}).format(new Date());

const VISIT_QR_ID = "11111111-1111-4111-8111-111111111111";
const VISIT_CASH_ID = "22222222-2222-4222-8222-222222222222";
const VISIT_QR_ONLY_ID = "33333333-3333-4333-8333-333333333333";

function corsHeaders(origin?: string) {
  return {
    "access-control-allow-origin": origin || "http://localhost:3000",
    "access-control-allow-credentials": "true",
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers":
      "authorization,content-type,x-csrf-token,idempotency-key",
  };
}

async function setupDoctorApi(page: Page, visitId: string) {
  let orders: Array<Record<string, unknown>> =
    visitId === VISIT_CASH_ID
      ? [
          {
            orderId: "ord-cash-1",
            orderCode: "ORD-CASH-1",
            orderingRoundId: "round-cash-1",
            roundNumber: 1,
            serviceId: "svc-xray-knee",
            serviceName: "Chụp X-quang khớp gối",
            serviceType: "IMAGING",
            clinicalReason: "Đau khớp gối phải",
            bodyArea: "Khớp gối phải",
            priceSnapshot: 250_000,
            orderStatus: "ORDERED",
            paymentStatus: "PENDING_PAYMENT",
            diagnostic: null,
            laboratoryAssignment: null,
          },
        ]
      : [];

  let qrAttempt: Record<string, unknown> | null = null;
  let cashQueuedCalls = 0;
  let qrCreatedCalls = 0;

  await page.addInitScript(() => {
    localStorage.setItem("otcms.auth.hasSession", "1");
    localStorage.removeItem("otcms:doctor-demo-mode");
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
        accessToken: "e2e-doc-token",
        expiresIn: 3600,
        accountId: "doc-acc-1",
        accountType: "DOCTOR",
      });
    }
    if (url.pathname === "/api/v1/me") {
      return respond({
        id: "doc-acc-1",
        kind: "STAFF",
        displayName: "BS. Trần Minh Khang",
        role: "DOCTOR",
        accountType: "DOCTOR",
        status: "ACTIVE",
        username: "doctor1",
        mustChangePassword: false,
      });
    }
    if (url.pathname.includes("/notifications")) {
      return respond({ items: [], unreadCount: 0, total: 0 });
    }
    if (url.pathname === "/api/v1/doctor/visits/active") {
      return respond({
        items: [
          {
            visitId,
            appointmentId: "apt-doc-1",
            patientId: "pat-doc-1",
            patientName: "Nguyễn Văn Hùng",
            patientCode: "BN-000888",
            status: "IN_EXAMINATION",
            serviceName: "Khám Chấn thương Chỉnh hình",
            scheduledAt: `${TODAY}T08:30:00+07:00`,
            source: "BOOKED",
          },
        ],
      });
    }
    if (url.pathname === `/api/v1/visits/${visitId}/exam-queue-entry`) {
      return respond({
        visitId,
        appointmentId: "apt-doc-1",
        patientProfileId: "pat-doc-1",
        patientName: "Nguyễn Văn Hùng",
        status: "IN_EXAMINATION",
        source: "SCHEDULED",
      });
    }
    if (url.pathname === "/api/v1/appointments/apt-doc-1") {
      return respond({
        id: "apt-doc-1",
        patientProfileId: "pat-doc-1",
        patientName: "Nguyễn Văn Hùng",
        patientCode: "BN-000888",
        serviceName: "Khám Chấn thương Chỉnh hình",
        startTime: `${TODAY}T08:30:00+07:00`,
        status: "IN_PROGRESS",
        visitId,
      });
    }
    if (url.pathname.endsWith("/medical-history")) {
      return respond({ allergies: "", medicalHistory: "" });
    }
    if (url.pathname === "/api/v1/staff/clinic-services") {
      return respond({
        items: [
          {
            id: "svc-xray-knee",
            name: "Chụp X-quang khớp gối",
            description: "X-quang thẳng nghiêng",
            type: "IMAGING",
            price: 250_000,
            active: true,
            modality: "X_RAY",
          },
        ],
      });
    }
    if (url.pathname === `/api/v1/visits/${visitId}/imaging-orders`) {
      return respond({ items: orders });
    }
    if (url.pathname === `/api/v1/visits/${visitId}/laboratory-orders`) {
      if (url.pathname === "/api/v1/clinical/icd10-codes") {
        return respond([]);
      }
      if (
        url.pathname.endsWith("/examination") ||
        url.pathname.endsWith("/after-visit-advice") ||
        url.pathname.endsWith("/prescription") ||
        url.pathname.endsWith("/result-sheets") ||
        url.pathname.endsWith("/amendments/current")
      ) {
        return respond({ code: "NOT_FOUND" }, 404);
      }
      return respond({ items: [] });
    }
    if (url.pathname === `/api/v1/visits/${visitId}/laboratory-results`) {
      if (url.pathname === "/api/v1/clinical/icd10-codes") {
        return respond([]);
      }
      if (
        url.pathname.endsWith("/examination") ||
        url.pathname.endsWith("/after-visit-advice") ||
        url.pathname.endsWith("/prescription") ||
        url.pathname.endsWith("/result-sheets") ||
        url.pathname.endsWith("/amendments/current")
      ) {
        return respond({ code: "NOT_FOUND" }, 404);
      }
      return respond({ items: [] });
    }
    if (
      url.pathname === `/api/v1/visits/${visitId}/diagnostic-imaging-requests`
    ) {
      if (url.pathname === "/api/v1/clinical/icd10-codes") {
        return respond([]);
      }
      if (
        url.pathname.endsWith("/examination") ||
        url.pathname.endsWith("/after-visit-advice") ||
        url.pathname.endsWith("/prescription") ||
        url.pathname.endsWith("/result-sheets") ||
        url.pathname.endsWith("/amendments/current")
      ) {
        return respond({ code: "NOT_FOUND" }, 404);
      }
      return respond({ items: [] });
    }
    if (
      url.pathname === `/api/v1/visits/${visitId}/imaging-requests` &&
      request.method() === "POST"
    ) {
      orders = [
        {
          orderId: "ord-qr-1",
          orderCode: "ORD-QR-1",
          orderingRoundId: "round-qr-1",
          roundNumber: 1,
          serviceId: "svc-xray-knee",
          serviceName: "Chụp X-quang khớp gối",
          serviceType: "IMAGING",
          clinicalReason: "Đau gối sau chấn thương",
          bodyArea: "Khớp gối trái",
          priceSnapshot: 250_000,
          orderStatus: "ORDERED",
          paymentStatus: "PENDING_PAYMENT",
          diagnostic: null,
          laboratoryAssignment: null,
        },
      ];
      return respond(
        {
          orderingRoundId: "round-qr-1",
          roundNumber: 1,
          orders: [
            {
              orderId: "ord-qr-1",
              orderCode: "ORD-QR-1",
              serviceId: "svc-xray-knee",
              serviceName: "Chụp X-quang khớp gối",
              serviceType: "IMAGING",
              clinicalReason: "Đau gối sau chấn thương",
              bodyArea: "Khớp gối trái",
              priceSnapshot: 250_000,
              orderStatus: "ORDERED",
              paymentStatus: "PENDING_PAYMENT",
            },
          ],
        },
        201,
      );
    }
    if (
      url.pathname ===
        `/api/v1/visits/${visitId}/clinical-order-payment-items` &&
      request.method() === "GET"
    ) {
      return respond({
        visitId,
        payable: true,
        blockedReason: null,
        resumableAttempt: qrAttempt,
        resumableItemIds: qrAttempt ? ["inv-item-1"] : [],
        items: orders
          .filter((o) => o.paymentStatus !== "PAID")
          .map((o) => ({
            itemId: "inv-item-1",
            serviceOrderId: o.orderId,
            serviceName: o.serviceName,
            serviceType: o.serviceType,
            roundNumber: o.roundNumber,
            quantity: 1,
            unitPrice: 250_000,
            lineTotal: 250_000,
            status: "PENDING",
          })),
      });
    }
    if (
      url.pathname ===
        `/api/v1/visits/${visitId}/clinical-order-payment-attempts` &&
      request.method() === "POST"
    ) {
      qrCreatedCalls++;
      qrAttempt = {
        id: "pay-attempt-qr-1",
        invoiceId: "inv-1",
        channel: "COUNTER_QR",
        provider: "PAYOS",
        providerOrderCode: 90012345,
        amount: 250_000,
        status: "PENDING",
        checkoutUrl: "https://pay.payos.vn/web/e2e-qr-demo",
        qrCode:
          "00020101021238570010A000000727012700069704220113E2E-PAYOS-DEMO",
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
        createdAt: new Date().toISOString(),
      };
      return respond(qrAttempt, 200);
    }
    if (
      url.pathname ===
        "/api/v1/payment-attempts/pay-attempt-qr-1/reconciliation" &&
      request.method() === "POST"
    ) {
      qrAttempt = {
        ...qrAttempt,
        status: "CONFIRMED",
        confirmedAt: new Date().toISOString(),
      };
      orders = orders.map((o) => ({ ...o, paymentStatus: "PAID" }));
      return respond(qrAttempt);
    }
    if (
      url.pathname ===
        `/api/v1/visits/${visitId}/clinical-orders/cash-counter-queue` &&
      request.method() === "POST"
    ) {
      cashQueuedCalls++;
      qrAttempt = null;
      return respond({
        visitId,
        queuedAt: `${TODAY}T08:15:00+07:00`,
        alreadyPaid: false,
        queuedRoundCount: 1,
      });
    }
    if (url.pathname === "/api/v1/clinical/icd10-codes") {
      return respond([]);
    }
    if (
      url.pathname.endsWith("/examination") ||
      url.pathname.endsWith("/after-visit-advice") ||
      url.pathname.endsWith("/prescription") ||
      url.pathname.endsWith("/result-sheets") ||
      url.pathname.endsWith("/amendments/current")
    ) {
      return respond({ code: "NOT_FOUND" }, 404);
    }
    return respond({ items: [] });
  });

  return {
    getCashQueuedCalls: () => cashQueuedCalls,
    getQrCreatedCalls: () => qrCreatedCalls,
  };
}

async function setupReceptionFifoApi(page: Page) {
  let cashOrderPaid = false;
  let cashPaymentPayload: Record<string, unknown> | null = null;

  const appointments = [
    {
      id: "apt-unpaid-1",
      patientProfileId: "pat-unpaid-1",
      patientCode: "BN-000011",
      patientName: "Nguyễn Văn An",
      serviceId: "svc-exam",
      serviceName: "Khám Chấn thương Chỉnh hình",
      servicePrice: 200_000,
      doctorId: "doc-1",
      doctorDisplayName: "BS. Trần Minh Khang",
      status: "CONFIRMED",
      startTime: `${TODAY}T09:00:00+07:00`,
      endTime: `${TODAY}T09:30:00+07:00`,
      visitId: null,
      examFeePaid: false,
      receptionQueueNumber: 1,
    },
    {
      id: "apt-unpaid-2",
      patientProfileId: "pat-unpaid-2",
      patientCode: "BN-000012",
      patientName: "Lê Thị Cúc",
      serviceId: "svc-exam",
      serviceName: "Khám Chấn thương Chỉnh hình",
      servicePrice: 200_000,
      doctorId: "doc-1",
      doctorDisplayName: "BS. Trần Minh Khang",
      status: "CONFIRMED",
      startTime: `${TODAY}T09:30:00+07:00`,
      endTime: `${TODAY}T10:00:00+07:00`,
      visitId: null,
      examFeePaid: false,
      receptionQueueNumber: 2,
    },
    {
      id: "apt-paid-qr",
      patientProfileId: "pat-paid-qr",
      patientCode: "BN-000013",
      patientName: "Phạm Minh Đức",
      serviceId: "svc-exam",
      serviceName: "Khám Chấn thương Chỉnh hình",
      servicePrice: 200_000,
      doctorId: "doc-1",
      doctorDisplayName: "BS. Trần Minh Khang",
      status: "CONFIRMED",
      startTime: `${TODAY}T08:00:00+07:00`,
      endTime: `${TODAY}T08:30:00+07:00`,
      visitId: null,
      examFeePaid: true,
      receptionQueueNumber: 3,
    },
  ];

  const arrivals = [
    {
      appointmentId: "apt-unpaid-1",
      patientProfileId: "pat-unpaid-1",
      source: "RECEPTIONIST",
      arrivedAt: `${TODAY}T08:10:00+07:00`,
      state: "ARRIVED",
      recordedAt: `${TODAY}T08:10:00+07:00`,
    },
    {
      appointmentId: "apt-unpaid-2",
      patientProfileId: "pat-unpaid-2",
      source: "RECEPTIONIST",
      arrivedAt: `${TODAY}T08:20:00+07:00`,
      state: "ARRIVED",
      recordedAt: `${TODAY}T08:20:00+07:00`,
    },
  ];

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
        displayName: "Lễ tân Minh",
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
    if (url.pathname === "/api/v1/appointments" && request.method() === "GET") {
      return respond({
        items: appointments,
        page: 0,
        size: 50,
        totalElements: appointments.length,
        totalPages: 1,
      });
    }
    if (
      url.pathname === "/api/v1/appointment-arrivals" &&
      request.method() === "GET"
    ) {
      return respond({ items: arrivals });
    }
    if (url.pathname === "/api/v1/reception/clinical-ordering-rounds") {
      return respond({
        page: 0,
        size: 50,
        hasMore: false,
        items: [
          {
            roundId: "round-cash-1",
            visitId: VISIT_CASH_ID,
            patientProfileId: "pat-cash-1",
            patientName: "Trần Thị Bình",
            roundNumber: 1,
            orderedAt: `${TODAY}T08:12:00+07:00`,
            cashCounterQueuedAt: `${TODAY}T08:15:00+07:00`,
            orders: [
              {
                orderId: "ord-cash-1",
                orderCode: "ORD-CASH-1",
                orderingRoundId: "round-cash-1",
                roundNumber: 1,
                serviceId: "svc-xray-knee",
                serviceName: "Chụp X-quang khớp gối",
                serviceType: "IMAGING",
                clinicalReason: "Đau khớp gối",
                bodyArea: "Khớp gối",
                priceSnapshot: 250_000,
                orderStatus: "ORDERED",
                paymentStatus: cashOrderPaid ? "PAID" : "PENDING_PAYMENT",
                diagnostic: null,
                laboratoryAssignment: null,
              },
            ],
          },
          {
            roundId: "round-qr-only",
            visitId: VISIT_QR_ONLY_ID,
            patientProfileId: "pat-qr-only",
            patientName: "Hoàng Văn Đang Quét QR",
            roundNumber: 1,
            orderedAt: `${TODAY}T08:05:00+07:00`,
            cashCounterQueuedAt: null,
            orders: [
              {
                orderId: "ord-qr-only",
                orderCode: "ORD-QR-ONLY",
                orderingRoundId: "round-qr-only",
                roundNumber: 1,
                serviceId: "svc-xray-knee",
                serviceName: "Siêu âm khớp vai",
                serviceType: "IMAGING",
                clinicalReason: "Đau vai",
                bodyArea: "Vai",
                priceSnapshot: 180_000,
                orderStatus: "ORDERED",
                paymentStatus: "PENDING_PAYMENT",
                diagnostic: null,
                laboratoryAssignment: null,
              },
            ],
          },
        ],
      });
    }
    if (
      url.pathname === "/api/v1/reception/counter-claims" &&
      request.method() === "GET"
    ) {
      return respond({
        currentAccountId: "rec-acc-1",
        assignedCounterLabel: "Quầy lễ tân 01",
        claims: [],
        onActiveShift: true,
      });
    }
    if (
      url.pathname.startsWith("/api/v1/reception/counter-claims/") &&
      request.method() === "POST"
    ) {
      const targetId = url.pathname.split("/").pop();
      return respond({
        claimed: true,
        claim: {
          appointmentId: targetId,
          claimedByAccountId: "rec-acc-1",
          holderLabel: "Quầy lễ tân 01",
          expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
        },
        conflictMessage: null,
      });
    }
    if (
      url.pathname.startsWith("/api/v1/reception/counter-claims/") &&
      request.method() === "DELETE"
    ) {
      return route.fulfill({ status: 204, headers });
    }
    if (
      url.pathname ===
        `/api/v1/visits/${VISIT_CASH_ID}/clinical-order-payment-items` &&
      request.method() === "GET"
    ) {
      return respond({
        visitId: VISIT_CASH_ID,
        payable: !cashOrderPaid,
        blockedReason: null,
        resumableAttempt: null,
        resumableItemIds: [],
        items: cashOrderPaid
          ? []
          : [
              {
                itemId: "inv-item-cash-1",
                serviceOrderId: "ord-cash-1",
                serviceName: "Chụp X-quang khớp gối",
                serviceType: "IMAGING",
                roundNumber: 1,
                quantity: 1,
                unitPrice: 250_000,
                lineTotal: 250_000,
                status: "PENDING",
              },
            ],
      });
    }
    if (
      url.pathname ===
        `/api/v1/visits/${VISIT_CASH_ID}/clinical-order-counter-payments` &&
      request.method() === "POST"
    ) {
      cashPaymentPayload = request.postDataJSON() as Record<string, unknown>;
      cashOrderPaid = true;
      return respond({
        id: "pay-cash-receipt-1",
        invoiceId: "inv-cash-1",
        channel: "COUNTER",
        method: "CASH",
        amount: 250_000,
        status: "CONFIRMED",
        confirmedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      });
    }
    if (url.pathname === "/api/v1/payments/pay-cash-receipt-1/receipt") {
      return respond({
        paymentId: "pay-cash-receipt-1",
        receiptNumber: "RC-2026-0001",
        invoiceNumber: "INV-2026-0001",
        patientName: "Trần Thị Bình",
        amount: 250_000,
        method: "CASH",
        paidAt: new Date().toISOString(),
        cashierName: "Lễ tân Minh",
        items: [
          {
            description: "Chụp X-quang khớp gối · CĐHA · Đợt 1",
            quantity: 1,
            unitPrice: 250_000,
            lineTotal: 250_000,
          },
        ],
      });
    }
    if (url.pathname === "/api/v1/clinical/icd10-codes") {
      return respond([]);
    }
    if (
      url.pathname.endsWith("/examination") ||
      url.pathname.endsWith("/after-visit-advice") ||
      url.pathname.endsWith("/prescription") ||
      url.pathname.endsWith("/result-sheets") ||
      url.pathname.endsWith("/amendments/current")
    ) {
      return respond({ code: "NOT_FOUND" }, 404);
    }
    return respond({ items: [] });
  });

  return {
    getCashPaymentPayload: () => cashPaymentPayload,
  };
}

test.describe("Luồng thanh toán chỉ định tại phòng bác sĩ & Luồng gộp FIFO quầy lễ tân", () => {
  test("1. Bác sĩ tạo chỉ định → chọn Tạo mã QR ngay → thanh toán QR thành công (không xếp số ở quầy lễ tân)", async ({
    page,
  }) => {
    const tracker = await setupDoctorApi(page, VISIT_QR_ID);

    await page.goto(`doctor/visits/${VISIT_QR_ID}/paraclinical`);
    await expect(
      page.getByRole("heading", { name: "2. Chỉ định & Kết quả cận lâm sàng" }),
    ).toBeVisible();

    await page.getByRole("button", { name: /Chỉ định mới/i }).click();
    await page.getByText("Chụp X-quang khớp gối").click();
    await page.getByLabel(/Lý do lâm sàng/i).fill("Đau gối sau chấn thương");
    await page.getByLabel(/Vùng cần chụp/i).fill("Khớp gối trái");
    await page.getByRole("checkbox").last().click();
    await page.getByRole("button", { name: /Gửi chỉ định/i }).click();

    // Sau khi gửi chỉ định, popup KHÔNG tự bật (bác sĩ có thể tạo thêm nhiều chỉ định rồi mới bấm thanh toán gộp)
    await expect(
      page.getByRole("heading", { name: "Thanh toán chỉ định cận lâm sàng" }),
    ).toHaveCount(0);

    // Bác sĩ chủ động bấm "Thanh toán chỉ định" để chọn hình thức thanh toán gộp rồi bấm Xác nhận
    await page.getByRole("button", { name: /Thanh toán chỉ định/i }).click();
    await expect(
      page.getByRole("heading", { name: "Thanh toán chỉ định cận lâm sàng" }),
    ).toBeVisible();
    await expect(
      page.getByRole("radio", { name: /Thanh toán bằng QR/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("radio", { name: /Thanh toán bằng tiền mặt/i }),
    ).toBeVisible();

    // Chọn Thanh toán bằng QR rồi bấm Xác nhận
    await page.getByRole("radio", { name: /Thanh toán bằng QR/i }).click();
    await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
    await expect(
      page.getByText(/Đưa mã QR cho bệnh nhân quét bằng ứng dụng ngân hàng/i),
    ).toBeVisible();
    expect(tracker.getQrCreatedCalls()).toBe(1);
    expect(tracker.getCashQueuedCalls()).toBe(0);

    // Kiểm tra trạng thái -> PayOS xác nhận thanh toán thành công
    await page.getByRole("button", { name: /Kiểm tra trạng thái/i }).click();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: /Đã nhận thanh toán 250\.000/i }),
    ).toBeVisible();
    expect(tracker.getCashQueuedCalls()).toBe(0);
  });

  test("2. Bác sĩ mở chỉ định chưa thanh toán → xác nhận Ra quầy trả tiền mặt để xếp số ở quầy lễ tân", async ({
    page,
  }) => {
    const tracker = await setupDoctorApi(page, VISIT_CASH_ID);

    await page.goto(`doctor/visits/${VISIT_CASH_ID}/paraclinical`);
    await expect(
      page.getByRole("button", { name: /Thanh toán chỉ định/i }),
    ).toBeVisible();

    await page.getByRole("button", { name: /Thanh toán chỉ định/i }).click();
    await page
      .getByRole("radio", { name: /Thanh toán bằng tiền mặt/i })
      .click();
    await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
    await expect(
      page.getByText(/Đã xếp số thứ tự tại quầy lễ tân \(trả tiền mặt\)/i),
    ).toBeVisible();
    expect(tracker.getCashQueuedCalls()).toBe(1);
  });

  test("3. Quầy lễ tân: bỏ dropdown 3 luồng, xếp xen kẽ FIFO (T1 chưa TT → T2 chỉ định tiền mặt → T3 chưa TT), tách Đã TT QR, thu tiền mặt inline", async ({
    page,
  }) => {
    const tracker = await setupReceptionFifoApi(page);

    await page.goto("reception");
    await expect(
      page.getByRole("heading", { name: "Tiếp nhận bệnh nhân" }),
    ).toBeVisible();

    // Không còn dropdown chế độ 3 luồng
    await expect(page.getByLabel("Chế độ quầy")).toHaveCount(0);

    // Chỉ 3 người trong luồng chờ gộp FIFO (ẩn ca đang quét QR ở phòng BS và ca đã TT phí khám)
    await expect(page.getByText("Nguyễn Văn An")).toBeVisible();
    await expect(page.getByText("Trần Thị Bình")).toBeVisible();
    await expect(page.getByText("Lê Thị Cúc")).toBeVisible();
    await expect(page.getByText("Hoàng Văn Đang Quét QR")).toHaveCount(0);
    await expect(page.getByText("Phạm Minh Đức")).toHaveCount(0);

    // Đúng thứ tự xen kẽ FIFO: #1 An (08:10) → #2 Bình (08:15 tiền mặt chỉ định) → #3 Cúc (08:20)
    const rows = page.locator("tbody tr");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText("#1");
    await expect(rows.nth(0)).toContainText("Nguyễn Văn An");
    await expect(rows.nth(0)).toContainText("Dịch vụ khám");
    await expect(rows.nth(1)).toContainText("#2");
    await expect(rows.nth(1)).toContainText("Trần Thị Bình");
    await expect(rows.nth(1)).toContainText("Dịch vụ chỉ định");
    await expect(rows.nth(2)).toContainText("#3");
    await expect(rows.nth(2)).toContainText("Lê Thị Cúc");

    // Tab phụ "Chờ quét QR · Đã TT" vẫn hiển thị Phạm Minh Đức cho ca ngoại lệ
    await page.getByRole("button", { name: /Chờ quét QR · Đã TT/i }).click();
    await expect(page.getByText("Phạm Minh Đức")).toBeVisible();

    // Quay lại luồng chờ quầy & bấm Thu tiền mặt ngay trên màn Tiếp nhận
    await page.getByRole("button", { name: /Luồng chờ quầy/i }).click();
    await rows.nth(1).getByRole("button", { name: "Thu tiền mặt" }).click();

    await expect(
      page.getByText("Thu tiền mặt chỉ định · Trần Thị Bình"),
    ).toBeVisible();
    // Khóa cố định Tiền mặt tại quầy, không có dropdown chọn QR
    await expect(page.getByLabel("Phương thức thanh toán")).toHaveCount(0);
    await expect(page.getByText("Tiền mặt tại quầy")).toBeVisible();

    await page
      .getByRole("checkbox", { name: /Đã nhận tiền và kiểm tra đúng số tiền/i })
      .click();
    await page.getByRole("button", { name: "Xác nhận thu tiền" }).click();

    // Xác nhận gửi đúng CASH lên BE và mở biên lai
    await expect(
      page.getByText(/RC-2026-0001|Biên lai/i).first(),
    ).toBeVisible();
    expect(tracker.getCashPaymentPayload()).toEqual({
      method: "CASH",
      itemIds: ["inv-item-cash-1"],
    });
  });
});
