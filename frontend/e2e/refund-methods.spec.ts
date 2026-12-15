import {
  expect,
  test,
  type Browser,
  type Page,
  type Route,
} from "@playwright/test";

// Luồng hoàn tiền hai cách khi bác sĩ báo nghỉ: bệnh nhân chọn "Nhận tại phòng khám" (ngày hẹn)
// hoặc "Nhận bằng chuyển khoản" (OTP 6 số qua email) → admin thấy ở màn Chờ hoàn tiền theo cách
// nhận → chuyển khoản qua QR → bệnh nhân xác nhận đã/chưa nhận → Lịch sử thanh toán tab Hoàn tiền.
//
// Backend giả chạy trong tiến trình test, dùng chung cho trang bệnh nhân và trang admin, áp đúng
// luật của BE thật (OTP đúng mới ghi, sai thì không đổi gì; lọc theo cách nhận; null = tại quầy).

const APPOINTMENT_ID = "22222222-2222-2222-2222-222222222222";
const ITEM_ID = "55555555-5555-5555-5555-555555555555";
const INVOICE_NUMBER = "INV-0001";
const OTP = "246810";
const ACCOUNT_NUMBER = "0123456789";
const VIETCOMBANK = { bin: "970436", shortName: "Vietcombank" };
const PATIENT_NAME = "Nguyễn Xuân Anh";
const SERVICE_NAME = "Khám chuyên khoa Chấn thương Chỉnh hình";
const FEE = 300000;

type Refund = {
  method: "COUNTER" | "BANK_TRANSFER";
  status: "REFUND_PENDING" | "REFUNDED";
  pickupDate: string | null;
  bankBin: string | null;
  bankAccountNumber: string | null;
  bankAccountName: string | null;
  receiptStatus: "RECEIVED" | "NOT_RECEIVED" | null;
  refundedAt: string | null;
  refundedByAccountId?: string | null;
  refundNote?: string | null;
  /** Admin đã trả lời báo chưa nhận (null = chưa trả lời). */
  disputeResolution?: "VERIFIED_SENT" | "RETRANSFERRED" | null;
  disputeNote?: string | null;
};

type Role = "PATIENT" | "ADMIN" | "RECEPTIONIST";
const ACCOUNT_IDS: Record<Role, string> = {
  PATIENT: "account-patient-1",
  ADMIN: "account-admin-1",
  RECEPTIONIST: "account-reception-1",
};

class FakeBackend {
  refund: Refund | null = null;
  otpIssued = 0;
  wrongOtpSubmissions = 0;
  /** Thông báo BE thật sẽ gửi, để kiểm tra ai được báo. */
  notifications: { to: "PATIENT" | "ADMIN"; type: string; text: string }[] = [];

  appointmentDto() {
    const cancelled = this.refund !== null;
    const masked = this.refund?.bankAccountNumber
      ? `****${this.refund.bankAccountNumber.slice(-4)}`
      : null;
    return {
      id: APPOINTMENT_ID,
      patientProfileId: "p-1",
      patientName: PATIENT_NAME,
      serviceId: "svc-1",
      serviceName: SERVICE_NAME,
      servicePrice: FEE,
      doctorId: "doc-1",
      doctorDisplayName: "BS. Trần Minh Khang",
      status: cancelled ? "CANCELLED" : "CONFIRMED",
      bookingSource: "PATIENT_PORTAL",
      startTime: "2099-01-02T01:20:00Z",
      endTime: "2099-01-02T01:50:00Z",
      durationMinutes: 30,
      bufferMinutes: 0,
      occupiedUntil: "2099-01-02T01:50:00Z",
      examFeePaid: true,
      examFeeStatus: this.refund?.status ?? "PAID",
      visitId: null,
      sourceVisitId: null,
      doctorUnavailable: !cancelled,
      refundEligible: !cancelled,
      refund: this.refund
        ? {
            method: this.refund.method,
            status: this.refund.status,
            pickupDate: this.refund.pickupDate,
            bankShortName: this.refund.bankBin ? VIETCOMBANK.shortName : null,
            maskedAccountNumber: masked,
            receiptStatus: this.refund.receiptStatus,
          }
        : null,
    };
  }

  refundItem() {
    const r = this.refund!;
    return {
      itemId: ITEM_ID,
      invoiceId: "inv-1",
      invoiceNumber: INVOICE_NUMBER,
      patientId: "p-1",
      patientName: PATIENT_NAME,
      description: SERVICE_NAME,
      amount: FEE,
      status: r.status,
      reason: "Bệnh nhân chọn hoàn tiền",
      refundedAt: r.refundedAt,
      refundedByAccountId: r.refundedByAccountId ?? null,
      requestedAt: null,
      requestedByAccountId: null,
      requestNote: null,
      refundNote: r.refundNote ?? null,
      method: r.method,
      pickupDate: r.pickupDate,
      bankBin: r.bankBin,
      bankShortName: r.bankBin ? VIETCOMBANK.shortName : null,
      bankAccountNumber: r.bankAccountNumber,
      bankAccountName: r.bankAccountName,
      receiptStatus: r.receiptStatus,
      receiptAt: r.receiptStatus ? "2099-01-06T03:00:00Z" : null,
      disputeResolution: r.disputeResolution ?? null,
      disputeResolvedAt: r.disputeResolution ? "2099-01-07T03:00:00Z" : null,
      disputeNote: r.disputeNote ?? null,
    };
  }

  listRefunds(
    status: string | null,
    method: string | null,
    pickupDate: string | null,
  ) {
    const wanted = status === "REFUNDED" ? "REFUNDED" : "REFUND_PENDING";
    const items =
      this.refund &&
      this.refund.status === wanted &&
      (!method || this.refund.method === method) &&
      (!pickupDate || this.refund.pickupDate === pickupDate)
        ? [this.refundItem()]
        : [];
    return {
      items,
      page: 0,
      size: 20,
      totalItems: items.length,
      totalPages: items.length ? 1 : 0,
    };
  }
}

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({
    status,
    contentType: "application/json",
    headers: corsHeaders(route),
    body: JSON.stringify(body),
  });

const error = (route: Route, status: number, code: string) =>
  json(route, status, { error: { code, message: code } });

function corsHeaders(route: Route) {
  return {
    "access-control-allow-origin":
      route.request().headers().origin || "http://localhost:3000",
    "access-control-allow-credentials": "true",
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers": "authorization,content-type,x-csrf-token",
  };
}

async function openAs(
  browser: Browser,
  role: Role,
  be: FakeBackend,
): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(() =>
    localStorage.setItem("otcms.auth.hasSession", "1"),
  );
  const accountId = ACCOUNT_IDS[role];
  const isStaff = role !== "PATIENT";

  await page.route(/\/api\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    if (method === "OPTIONS")
      return route.fulfill({ status: 204, headers: corsHeaders(route) });

    // Phiên đăng nhập
    if (path === "/api/auth/csrf")
      return json(route, 200, { csrfToken: "test-csrf" });
    if (path === "/api/auth/refresh")
      return json(route, 200, {
        accessToken: "test-token",
        expiresIn: 3600,
        accountId,
        accountType: role,
      });
    if (path === "/api/v1/me")
      return json(route, 200, {
        id: accountId,
        kind: isStaff ? "STAFF" : "PATIENT",
        displayName: isStaff ? "Nhân viên phòng khám" : PATIENT_NAME,
        role,
        accountType: role,
        status: "ACTIVE",
        username: role.toLowerCase(),
        mustChangePassword: false,
      });
    if (path === "/api/v1/me/patient-account")
      return json(route, 200, {
        id: accountId,
        displayName: PATIENT_NAME,
        email: "an@example.com",
        status: "ACTIVE",
      });
    // Khung lễ tân cần biết quầy đang nhận trước khi hiện nội dung.
    if (path === "/api/v1/reception/counter-claims" && method === "GET")
      return json(route, 200, {
        currentAccountId: accountId,
        assignedCounterLabel: "Quầy lễ tân 01",
        claims: [],
        onActiveShift: true,
      });
    if (path === "/api/v1/me/notifications/unread-count")
      return json(route, 200, { unreadCount: 0 });
    if (path === "/api/v1/me/patient-profiles")
      return json(route, 200, {
        items: [
          {
            patientProfileId: "p-1",
            fullName: PATIENT_NAME,
            dateOfBirth: "1990-01-01",
            gender: "FEMALE",
          },
        ],
      });

    // Bệnh nhân
    if (path === `/api/v1/appointments/${APPOINTMENT_ID}` && method === "GET")
      return json(route, 200, be.appointmentDto());
    if (path === "/api/v1/refund-banks")
      return json(route, 200, [
        { ...VIETCOMBANK, name: "Ngân hàng TMCP Ngoại thương Việt Nam" },
        { bin: "970418", shortName: "BIDV", name: "Ngân hàng TMCP BIDV" },
      ]);
    if (
      path ===
      `/api/v1/appointments/${APPOINTMENT_ID}/unavailability-refund/otp`
    ) {
      be.otpIssued += 1;
      return json(route, 200, { maskedEmail: "a***@example.com" });
    }
    if (
      path === `/api/v1/appointments/${APPOINTMENT_ID}/unavailability-refund`
    ) {
      const body = request.postDataJSON() as Record<string, string>;
      if (be.refund) return error(route, 409, "APPOINTMENT_NOT_CHANGEABLE");
      if (body.method === "BANK_TRANSFER") {
        if (be.otpIssued === 0 || body.otpCode !== OTP) {
          be.wrongOtpSubmissions += 1;
          return error(route, 422, "REFUND_OTP_INVALID");
        }
        be.refund = {
          method: "BANK_TRANSFER",
          status: "REFUND_PENDING",
          pickupDate: null,
          bankBin: body.bankBin,
          bankAccountNumber: body.accountNumber,
          bankAccountName: body.accountName,
          receiptStatus: null,
          refundedAt: null,
        };
      } else {
        be.refund = {
          method: "COUNTER",
          status: "REFUND_PENDING",
          pickupDate: body.refundDate,
          bankBin: null,
          bankAccountNumber: null,
          bankAccountName: null,
          receiptStatus: null,
          refundedAt: null,
        };
      }
      return route.fulfill({ status: 204, headers: corsHeaders(route) });
    }
    if (path === `/api/v1/appointments/${APPOINTMENT_ID}/refund-receipt`) {
      const { received } = request.postDataJSON() as { received: boolean };
      const r = be.refund;
      if (!r || r.status !== "REFUNDED" || r.receiptStatus)
        return error(route, 409, "APPOINTMENT_NOT_CHANGEABLE");
      r.receiptStatus = received ? "RECEIVED" : "NOT_RECEIVED";
      // Câu trả lời mới của bệnh nhân mở lại báo cáo, như BE thật.
      r.disputeResolution = null;
      r.disputeNote = null;
      if (!received)
        be.notifications.push({
          to: "ADMIN",
          type: "REFUND_RECEIPT_DISPUTED",
          text: `${PATIENT_NAME} báo chưa nhận được tiền hoàn ${INVOICE_NUMBER}`,
        });
      return route.fulfill({ status: 204, headers: corsHeaders(route) });
    }

    // Admin
    if (path === "/api/v1/admin/refunds")
      return json(
        route,
        200,
        be.listRefunds(
          url.searchParams.get("status"),
          url.searchParams.get("method"),
          url.searchParams.get("pickupDate"),
        ),
      );
    if (path === `/api/v1/invoice-items/${ITEM_ID}/counter-refund-handover`) {
      // BE thật: chỉ lễ tân, chỉ khoản tại quầy còn chờ hoàn, bắt buộc ghi chú xác minh.
      const r = be.refund;
      const { note } = request.postDataJSON() as { note?: string };
      if (role !== "RECEPTIONIST") return error(route, 403, "FORBIDDEN");
      if (!note?.trim()) return error(route, 400, "MSG-39");
      if (!r || r.method !== "COUNTER" || r.status !== "REFUND_PENDING")
        return error(route, 409, "MSG-42");
      r.status = "REFUNDED";
      r.refundedAt = "2099-01-05T03:00:00Z";
      r.refundedByAccountId = accountId;
      r.refundNote = note.trim();
      be.notifications.push({
        to: "PATIENT",
        type: "REFUND_PAID_AT_COUNTER",
        text: "Đã hoàn tiền tại quầy, vui lòng xác nhận",
      });
      return json(route, 200, be.refundItem());
    }
    if (path === `/api/v1/invoice-items/${ITEM_ID}/refund-dispute-resolution`) {
      // BE thật: chỉ admin/owner, ghi chú bắt buộc, chỉ khi bệnh nhân đang báo chưa nhận và chưa ai trả lời.
      const r = be.refund;
      const body = request.postDataJSON() as {
        resolution?: string;
        note?: string;
      };
      if (role !== "ADMIN") return error(route, 403, "FORBIDDEN");
      if (!body.note?.trim()) return error(route, 400, "MSG-39");
      if (
        !r ||
        r.status !== "REFUNDED" ||
        r.receiptStatus !== "NOT_RECEIVED" ||
        r.disputeResolution
      )
        return error(route, 409, "MSG-42");
      if (body.resolution === "RETRANSFERRED") {
        if (r.method !== "BANK_TRANSFER") return error(route, 409, "MSG-42");
        // Chuyển lại: xóa phản hồi để bệnh nhân xác nhận lại.
        r.receiptStatus = null;
        r.disputeResolution = "RETRANSFERRED";
        be.notifications.push({
          to: "PATIENT",
          type: "REFUND_RETRANSFERRED",
          text: "Đã chuyển lại tiền hoàn, vui lòng xác nhận",
        });
      } else if (body.resolution === "VERIFIED_SENT") {
        r.disputeResolution = "VERIFIED_SENT";
        be.notifications.push({
          to: "PATIENT",
          type: "REFUND_DISPUTE_VERIFIED",
          text: "Đã kiểm tra tiền hoàn đã gửi",
        });
      } else return error(route, 400, "MSG-54");
      r.disputeNote = body.note.trim();
      return json(route, 200, be.refundItem());
    }
    if (path === `/api/v1/invoice-items/${ITEM_ID}/refund-confirmation`) {
      const r = be.refund!;
      r.status = "REFUNDED";
      r.refundedAt = "2099-01-05T03:00:00Z";
      r.refundedByAccountId = accountId;
      be.notifications.push(
        r.method === "BANK_TRANSFER"
          ? {
              to: "PATIENT",
              type: "REFUND_TRANSFERRED",
              text: `Đã chuyển khoản tới ${VIETCOMBANK.shortName} ****${r.bankAccountNumber!.slice(-4)}`,
            }
          : {
              to: "PATIENT",
              type: "REFUND_PAID_AT_COUNTER",
              text: "Đã hoàn tiền tại quầy",
            },
      );
      return json(route, 200, be.refundItem());
    }
    if (path === "/api/v1/payments")
      return json(route, 200, {
        items: [],
        page: 0,
        size: 20,
        totalItems: 0,
        totalPages: 0,
      });

    // Không để lời gọi lọt ra backend thật (401 từ BE thật sẽ đăng xuất phiên giả).
    console.log(`[unmocked] ${method} ${path}`);
    return error(route, 404, "NOT_MOCKED");
  });
  return page;
}

/** Hàng của khoản hoàn tiền trên bảng admin. */
const refundRow = (page: Page) =>
  page.getByRole("row").filter({ hasText: INVOICE_NUMBER });

test.describe("Hoàn tiền khi bác sĩ báo nghỉ: hai cách nhận tiền", () => {
  test("chuyển khoản: OTP → admin chuyển qua QR → bệnh nhân báo chưa nhận → lịch sử", async ({
    browser,
  }) => {
    const be = new FakeBackend();
    const patient = await openAs(browser, "PATIENT", be);

    // 1. Bệnh nhân bấm Hoàn tiền: hiện hai cách nhận.
    await patient.goto(`portal/appointments/${APPOINTMENT_ID}`);
    await patient.getByRole("button", { name: "Hoàn tiền" }).click();
    const dialog = patient.getByRole("dialog");
    await expect(
      dialog.getByRole("button", { name: /Nhận tại phòng khám/ }),
    ).toBeVisible();
    await dialog
      .getByRole("button", { name: /Nhận bằng chuyển khoản/ })
      .click();

    // 2. Form chuyển khoản: thiếu thông tin thì không gửi mã.
    await dialog.getByRole("button", { name: "Xác minh" }).click();
    await expect(dialog.getByText("Vui lòng chọn ngân hàng.")).toBeVisible();
    await expect(
      dialog.getByText("Số tài khoản gồm 6 đến 19 chữ số."),
    ).toBeVisible();
    expect(be.otpIssued).toBe(0);

    // Số tài khoản chỉ giữ chữ số; tên tự viết hoa, bỏ dấu.
    await dialog.getByLabel("Ngân hàng").selectOption(VIETCOMBANK.bin);
    await dialog.getByLabel("Số tài khoản").fill("0123 456-789");
    await expect(dialog.getByLabel("Số tài khoản")).toHaveValue(ACCOUNT_NUMBER);
    await dialog.getByLabel("Tên chủ tài khoản").fill("nguyễn văn đức");
    await expect(dialog.getByLabel("Tên chủ tài khoản")).toHaveValue(
      "NGUYEN VAN DUC",
    );

    // 3. Xác minh → mã gửi tới email đã che.
    await dialog.getByRole("button", { name: "Xác minh" }).click();
    await expect(
      dialog.getByText(/Mã xác minh đã gửi tới a\*\*\*@example\.com/),
    ).toBeVisible();
    expect(be.otpIssued).toBe(1);
    await expect(
      dialog.getByRole("button", { name: /Gửi lại mã \(\d+s\)/ }),
    ).toBeDisabled();

    // 4. Mã sai: báo lỗi, chưa có yêu cầu hoàn tiền nào.
    await dialog.getByLabel("Mã xác minh").fill("111111");
    await dialog.getByRole("button", { name: "Gửi", exact: true }).click();
    await expect(
      dialog.getByText(/Mã xác minh không đúng hoặc đã hết hạn/),
    ).toBeVisible();
    expect(be.refund).toBeNull();

    // 5. Mã đúng → gửi thành công, lịch bị hủy, chờ hoàn tiền.
    // Bôi đen cả mã sai (Ctrl+A) rồi gõ mã mới: mã mới phải thay hẳn mã cũ.
    const otpInput = dialog.getByLabel("Mã xác minh");
    await otpInput.click();
    await patient.keyboard.press("ControlOrMeta+a");
    await patient.keyboard.type(OTP);
    await expect(otpInput).toHaveValue(OTP);
    await dialog.getByRole("button", { name: "Gửi", exact: true }).click();
    await expect(
      patient.getByText(
        /Đã gửi yêu cầu hoàn tiền qua chuyển khoản tới tài khoản Vietcombank \*\*\*\*6789 \(NGUYEN VAN DUC\)/,
      ),
    ).toBeVisible();
    expect(be.refund).toMatchObject({
      method: "BANK_TRANSFER",
      status: "REFUND_PENDING",
      bankBin: VIETCOMBANK.bin,
      bankAccountNumber: ACCOUNT_NUMBER,
      bankAccountName: "NGUYEN VAN DUC",
    });

    // 6. Admin: màn Chờ hoàn tiền có nhãn cách nhận, lọc được theo loại.
    const admin = await openAs(browser, "ADMIN", be);
    await admin.goto("admin/refunds");
    await expect(refundRow(admin)).toContainText("Nhận bằng chuyển khoản");
    await expect(refundRow(admin)).toContainText("Vietcombank · ****6789");
    // Danh sách không lộ số tài khoản đầy đủ.
    await expect(refundRow(admin)).not.toContainText(ACCOUNT_NUMBER);

    await admin.getByLabel("Cách nhận tiền").selectOption("COUNTER");
    await expect(
      admin.getByText("Không có khoản nào chờ hoàn tiền."),
    ).toBeVisible();
    await admin.getByLabel("Cách nhận tiền").selectOption("BANK_TRANSFER");
    await expect(refundRow(admin)).toBeVisible();

    // 7. Bấm hoàn tiền → hộp thoại QR với thông tin bệnh nhân, dịch vụ, số tiền.
    await refundRow(admin)
      .getByRole("button", { name: "Đã hoàn tiền" })
      .click();
    const transfer = admin.getByRole("dialog");
    await expect(
      transfer.getByRole("heading", { name: "Chuyển khoản hoàn tiền" }),
    ).toBeVisible();
    const qr = transfer.getByRole("img", {
      name: "Mã VietQR chuyển khoản hoàn tiền",
    });
    await expect(qr).toBeVisible();
    const payload = (await qr.getAttribute("data-payload")) ?? "";
    expect(payload).toContain(VIETCOMBANK.bin);
    expect(payload).toContain(ACCOUNT_NUMBER);
    expect(payload).toContain(
      `54${String(FEE).length.toString().padStart(2, "0")}${FEE}`,
    );
    expect(payload).toContain("HOAN TIEN INV0001");
    expect(payload).toMatch(/6304[0-9A-F]{4}$/);
    await expect(transfer).toContainText(PATIENT_NAME);
    await expect(transfer).toContainText(SERVICE_NAME);
    await expect(transfer).toContainText(/300\.000/);
    await expect(transfer).toContainText(ACCOUNT_NUMBER);
    await expect(transfer).toContainText("NGUYEN VAN DUC");

    await transfer.getByRole("button", { name: "Đã chuyển khoản" }).click();
    await expect(transfer).toBeHidden();
    expect(be.refund?.status).toBe("REFUNDED");
    expect(be.notifications).toContainEqual(
      expect.objectContaining({ to: "PATIENT", type: "REFUND_TRANSFERRED" }),
    );
    await expect(
      admin.getByText("Không có khoản nào chờ hoàn tiền."),
    ).toBeVisible();

    // 8. Bệnh nhân thấy đã chuyển khoản và được hỏi đã nhận tiền chưa.
    await patient.reload();
    await expect(
      patient.getByText(/phòng khám đã chuyển khoản hoàn phí khám/),
    ).toBeVisible();
    await expect(
      patient.getByRole("button", { name: "Đã nhận được tiền" }),
    ).toBeVisible();
    await patient.getByRole("button", { name: "Chưa nhận được" }).click();
    await expect(
      patient.getByText(/Bạn đã báo chưa nhận được tiền/),
    ).toBeVisible();
    await expect(
      patient.getByRole("button", { name: "Đã nhận được tiền" }),
    ).toBeHidden();
    expect(be.notifications).toContainEqual(
      expect.objectContaining({ to: "ADMIN", type: "REFUND_RECEIPT_DISPUTED" }),
    );

    // 9. Admin: tab Đã hoàn tiền hiện phản hồi "Chưa nhận".
    await admin.getByRole("button", { name: "Đã hoàn tiền" }).click();
    await expect(refundRow(admin)).toContainText("Chưa nhận");

    // 10. Báo chưa nhận đang chờ admin: bắt buộc ghi mã giao dịch rồi chuyển lại.
    await expect(refundRow(admin)).toContainText("Chờ admin xử lý");
    await refundRow(admin)
      .getByRole("button", { name: "Đã chuyển lại" })
      .click();
    const retransfer = admin.getByRole("dialog");
    const confirmRetransfer = retransfer.getByRole("button", {
      name: "Đã chuyển lại",
    });
    await expect(confirmRetransfer).toBeDisabled();
    await retransfer.getByLabel(/Mã giao dịch chuyển lại/).fill("GD998877");
    await confirmRetransfer.click();
    await expect(retransfer).toBeHidden();
    expect(be.refund).toMatchObject({
      status: "REFUNDED",
      receiptStatus: null,
      disputeResolution: "RETRANSFERRED",
      disputeNote: "GD998877",
    });
    expect(be.notifications).toContainEqual(
      expect.objectContaining({ to: "PATIENT", type: "REFUND_RETRANSFERRED" }),
    );
    await expect(refundRow(admin)).toContainText(
      "Đã chuyển lại, chờ bệnh nhân xác nhận",
    );
    await expect(refundRow(admin)).toContainText("GD998877");
    await expect(
      refundRow(admin).getByRole("button", { name: "Đã chuyển lại" }),
    ).toBeHidden();

    // 11. Bệnh nhân được hỏi lại và lần này đã nhận được tiền.
    await patient.reload();
    await patient.getByRole("button", { name: "Đã nhận được tiền" }).click();
    await expect(
      patient.getByText(/Bạn đã xác nhận đã nhận được tiền/),
    ).toBeVisible();
    expect(be.refund).toMatchObject({
      receiptStatus: "RECEIVED",
      disputeResolution: null,
    });

    // 12. Lịch sử thanh toán → tab Hoàn tiền lưu khoản đã hoàn.
    await admin.goto("admin/payments");
    await admin.getByRole("tab", { name: "Hoàn tiền" }).click();
    await expect(refundRow(admin)).toContainText("Nhận bằng chuyển khoản");
    await expect(refundRow(admin)).toContainText("Đã nhận");
    await admin.getByLabel("Cách nhận tiền").selectOption("COUNTER");
    await expect(
      admin.getByText("Chưa có khoản nào được hoàn tiền."),
    ).toBeVisible();
  });

  test("nhận tại phòng khám: chặn ngày quá khứ/cuối tuần → lễ tân đưa tiền → bệnh nhân xác nhận → lịch sử", async ({
    browser,
  }) => {
    const be = new FakeBackend();
    const patient = await openAs(browser, "PATIENT", be);

    await patient.goto(`portal/appointments/${APPOINTMENT_ID}`);
    await patient.getByRole("button", { name: "Hoàn tiền" }).click();
    const dialog = patient.getByRole("dialog");
    await dialog.getByRole("button", { name: /Nhận tại phòng khám/ }).click();

    const date = dialog.getByLabel("Ngày đến nhận tiền");
    const submit = dialog.getByRole("button", { name: "Xác nhận hoàn tiền" });

    // Ngày quá khứ
    await date.fill("2020-01-06");
    await submit.click();
    await expect(
      dialog.getByText("Ngày đến nhận hoàn tiền phải sau ngày hôm nay."),
    ).toBeVisible();
    // Thứ 7
    await date.fill("2099-01-03");
    await submit.click();
    await expect(
      dialog.getByText(
        "Không thể chọn Thứ 7 hoặc Chủ nhật để đến nhận hoàn tiền.",
      ),
    ).toBeVisible();
    expect(be.refund).toBeNull();

    // Thứ 2 hợp lệ
    await date.fill("2099-01-05");
    await submit.click();
    await expect(
      patient.getByText(
        /Đã xác nhận yêu cầu hoàn tiền\. Vui lòng đến phòng khám vào ngày 05\/01\/2099/,
      ),
    ).toBeVisible();
    expect(be.refund).toMatchObject({
      method: "COUNTER",
      pickupDate: "2099-01-05",
    });
    expect(be.otpIssued).toBe(0);

    // Admin: nhãn "Nhận tại phòng khám" + ngày hẹn, lọc được theo cách nhận.
    const admin = await openAs(browser, "ADMIN", be);
    await admin.goto("admin/refunds");
    await expect(refundRow(admin)).toContainText("Nhận tại phòng khám");
    await expect(refundRow(admin)).toContainText("Hẹn nhận 05/01/2099");
    await admin.getByLabel("Cách nhận tiền").selectOption("BANK_TRANSFER");
    await expect(
      admin.getByText("Không có khoản nào chờ hoàn tiền."),
    ).toBeVisible();
    await admin.getByLabel("Cách nhận tiền").selectOption("COUNTER");
    await expect(refundRow(admin)).toBeVisible();

    // Lễ tân: lọc theo ngày hẹn nhận tiền để biết ai đến hôm đó.
    const reception = await openAs(browser, "RECEPTIONIST", be);
    await reception.goto("reception/refunds");
    const pickupFilter = reception.getByLabel("Ngày hẹn nhận tiền");
    await pickupFilter.fill("2099-01-06");
    await expect(
      reception.getByText("Không có khoản nào chờ hoàn tiền."),
    ).toBeVisible();
    await pickupFilter.fill("2099-01-05");
    await expect(refundRow(reception)).toContainText("Hẹn nhận 05/01/2099");

    // Bệnh nhân đến quầy: lễ tân xác minh rồi ghi "Đã đưa tiền", bắt buộc ghi cách xác minh.
    await expect(
      refundRow(reception).getByRole("button", {
        name: "Gửi yêu cầu hoàn tiền",
      }),
    ).toHaveCount(0);
    await refundRow(reception)
      .getByRole("button", { name: "Đã đưa tiền cho bệnh nhân" })
      .click();
    const handover = reception.getByRole("dialog");
    const handoverSubmit = handover.getByRole("button", {
      name: "Đã đưa tiền",
    });
    await expect(handoverSubmit).toBeDisabled();
    await handover
      .getByLabel(/Cách xác minh người nhận/)
      .fill("Đã đối chiếu CCCD của bệnh nhân");
    await handoverSubmit.click();
    await expect(handover).toBeHidden();
    expect(be.refund).toMatchObject({
      status: "REFUNDED",
      refundedByAccountId: ACCOUNT_IDS.RECEPTIONIST,
      refundNote: "Đã đối chiếu CCCD của bệnh nhân",
    });
    expect(be.notifications).toContainEqual(
      expect.objectContaining({
        to: "PATIENT",
        type: "REFUND_PAID_AT_COUNTER",
      }),
    );

    // Bệnh nhân: được hỏi đã nhận tiền tại quầy chưa, xác nhận đã nhận.
    await patient.reload();
    await expect(
      patient.getByText(/đã hoàn phí khám .* cho bạn tại quầy/),
    ).toBeVisible();
    await expect(
      patient.getByText("Bạn đã nhận được tiền hoàn tại phòng khám chưa?"),
    ).toBeVisible();
    await patient.getByRole("button", { name: "Đã nhận được tiền" }).click();
    await expect(
      patient.getByText(/Bạn đã xác nhận đã nhận được tiền/),
    ).toBeVisible();
    await expect(
      patient.getByRole("button", { name: "Đã nhận được tiền" }),
    ).toHaveCount(0);
    expect(be.refund?.receiptStatus).toBe("RECEIVED");

    // Admin: tab Đã hoàn tiền có ghi chú xác minh và phản hồi "Đã nhận" của bệnh nhân.
    await admin
      .getByRole("group", { name: "Trạng thái hoàn tiền" })
      .getByRole("button", { name: "Đã hoàn tiền" })
      .click();
    await expect(refundRow(admin)).toContainText(
      "Ghi chú hoàn tiền: Đã đối chiếu CCCD của bệnh nhân",
    );
    await expect(refundRow(admin)).toContainText("Đã nhận");

    // Lịch sử thanh toán → tab Hoàn tiền.
    await admin.goto("admin/payments");
    await admin.getByRole("tab", { name: "Hoàn tiền" }).click();
    await expect(refundRow(admin)).toContainText("Nhận tại phòng khám");
    await expect(refundRow(admin)).toContainText("Đã nhận");
  });

  test("khiếu nại chuyển khoản: bệnh nhân báo chưa nhận → admin xử lý chuyển lại kèm ghi chú → bệnh nhân xác nhận đã nhận", async ({
    browser,
  }) => {
    const be = new FakeBackend();
    be.refund = {
      method: "BANK_TRANSFER",
      status: "REFUNDED",
      pickupDate: null,
      bankBin: VIETCOMBANK.bin,
      bankAccountNumber: ACCOUNT_NUMBER,
      bankAccountName: "NGUYEN VAN DUC",
      receiptStatus: null,
      refundedAt: "2099-01-05T03:00:00Z",
    };

    // 1. Bệnh nhân thấy trạng thái đã chuyển khoản và báo chưa nhận được tiền.
    const patient = await openAs(browser, "PATIENT", be);
    await patient.goto(`portal/appointments/${APPOINTMENT_ID}`);
    await expect(
      patient.getByText("Bạn đã nhận được tiền hoàn trong tài khoản chưa?"),
    ).toBeVisible();
    await patient.getByRole("button", { name: "Chưa nhận được" }).click();
    await expect(
      patient.getByText(
        /Bạn đã báo chưa nhận được tiền; phòng khám sẽ kiểm tra và liên hệ với bạn\./,
      ),
    ).toBeVisible();
    await expect(
      patient.getByRole("button", { name: "Đã nhận được tiền" }),
    ).toHaveCount(0);
    expect(be.refund.receiptStatus).toBe("NOT_RECEIVED");
    expect(be.notifications).toContainEqual(
      expect.objectContaining({ to: "ADMIN", type: "REFUND_RECEIPT_DISPUTED" }),
    );

    // 2. Admin mở tab Đã hoàn tiền, thấy khiếu nại và xử lý chuyển lại kèm ghi chú bắt buộc.
    const admin = await openAs(browser, "ADMIN", be);
    await admin.goto("admin/refunds");
    await admin
      .getByRole("group", { name: "Trạng thái hoàn tiền" })
      .getByRole("button", { name: "Đã hoàn tiền" })
      .click();
    await expect(refundRow(admin)).toContainText("Chưa nhận");
    await expect(refundRow(admin)).toContainText("Chờ admin xử lý");
    await expect(
      refundRow(admin).getByRole("button", {
        name: "Đã kiểm tra, tiền đã gửi",
      }),
    ).toBeVisible();
    await refundRow(admin)
      .getByRole("button", { name: "Đã chuyển lại" })
      .click();

    const retransferDialog = admin.getByRole("dialog");
    await expect(
      retransferDialog.getByRole("heading", {
        name: "Xác nhận đã chuyển lại tiền?",
      }),
    ).toBeVisible();
    const confirmRetransfer = retransferDialog.getByRole("button", {
      name: "Đã chuyển lại",
    });
    await expect(confirmRetransfer).toBeDisabled();
    await retransferDialog
      .getByLabel(/Mã giao dịch chuyển lại/)
      .fill("FT20990107001");
    await confirmRetransfer.click();
    await expect(retransferDialog).toBeHidden();

    expect(be.refund).toMatchObject({
      status: "REFUNDED",
      receiptStatus: null,
      disputeResolution: "RETRANSFERRED",
      disputeNote: "FT20990107001",
    });
    expect(be.notifications).toContainEqual(
      expect.objectContaining({ to: "PATIENT", type: "REFUND_RETRANSFERRED" }),
    );
    await expect(refundRow(admin)).toContainText(
      "Đã chuyển lại, chờ bệnh nhân xác nhận",
    );
    await expect(refundRow(admin)).toContainText("FT20990107001");
    await expect(
      refundRow(admin).getByRole("button", { name: "Đã chuyển lại" }),
    ).toHaveCount(0);

    // 3. Bệnh nhân tải lại trang, thấy trạng thái mới và xác nhận đã nhận được tiền.
    await patient.reload();
    await expect(
      patient.getByText(/Vui lòng kiểm tra tài khoản và xác nhận bên dưới\./),
    ).toBeVisible();
    await expect(
      patient.getByText("Bạn đã nhận được tiền hoàn trong tài khoản chưa?"),
    ).toBeVisible();
    await patient.getByRole("button", { name: "Đã nhận được tiền" }).click();
    await expect(
      patient.getByText(/Bạn đã xác nhận đã nhận được tiền\./),
    ).toBeVisible();
    expect(be.refund).toMatchObject({
      receiptStatus: "RECEIVED",
      disputeResolution: null,
    });

    // 4. Admin tải lại tab Đã hoàn tiền và thấy trạng thái Đã nhận.
    await admin.reload();
    await admin
      .getByRole("group", { name: "Trạng thái hoàn tiền" })
      .getByRole("button", { name: "Đã hoàn tiền" })
      .click();
    await expect(refundRow(admin)).toContainText("Đã nhận");
  });

  test("khiếu nại chuyển khoản: chặn thiếu thông tin/OTP sai và admin xác minh tiền đã gửi (VERIFIED_SENT)", async ({
    browser,
  }) => {
    const be = new FakeBackend();

    // (a) Thiếu thông tin ngân hàng hoặc nhập OTP sai thì không lưu hoàn tiền.
    const patient = await openAs(browser, "PATIENT", be);
    await patient.goto(`portal/appointments/${APPOINTMENT_ID}`);
    await patient.getByRole("button", { name: "Hoàn tiền" }).click();
    const dialog = patient.getByRole("dialog");
    await dialog
      .getByRole("button", { name: /Nhận bằng chuyển khoản/ })
      .click();

    await dialog.getByRole("button", { name: "Xác minh" }).click();
    await expect(dialog.getByText("Vui lòng chọn ngân hàng.")).toBeVisible();
    await expect(
      dialog.getByText("Số tài khoản gồm 6 đến 19 chữ số."),
    ).toBeVisible();
    expect(be.otpIssued).toBe(0);
    expect(be.refund).toBeNull();

    await dialog.getByLabel("Ngân hàng").selectOption(VIETCOMBANK.bin);
    await dialog.getByLabel("Số tài khoản").fill(ACCOUNT_NUMBER);
    await dialog.getByLabel("Tên chủ tài khoản").fill("NGUYEN VAN DUC");
    await dialog.getByRole("button", { name: "Xác minh" }).click();
    expect(be.otpIssued).toBe(1);

    await dialog.getByLabel("Mã xác minh").fill("999999");
    await dialog.getByRole("button", { name: "Gửi", exact: true }).click();
    await expect(
      dialog.getByText(/Mã xác minh không đúng hoặc đã hết hạn/),
    ).toBeVisible();
    expect(be.wrongOtpSubmissions).toBe(1);
    expect(be.refund).toBeNull();

    // (b) Bệnh nhân báo chưa nhận → admin xác minh đã gửi (VERIFIED_SENT) kèm ghi chú bắt buộc.
    be.refund = {
      method: "BANK_TRANSFER",
      status: "REFUNDED",
      pickupDate: null,
      bankBin: VIETCOMBANK.bin,
      bankAccountNumber: ACCOUNT_NUMBER,
      bankAccountName: "NGUYEN VAN DUC",
      receiptStatus: null,
      refundedAt: "2099-01-05T03:00:00Z",
    };
    await patient.reload();
    await patient.getByRole("button", { name: "Chưa nhận được" }).click();
    expect(be.refund.receiptStatus).toBe("NOT_RECEIVED");

    const admin = await openAs(browser, "ADMIN", be);
    await admin.goto("admin/refunds");
    await admin
      .getByRole("group", { name: "Trạng thái hoàn tiền" })
      .getByRole("button", { name: "Đã hoàn tiền" })
      .click();
    await refundRow(admin)
      .getByRole("button", { name: "Đã kiểm tra, tiền đã gửi" })
      .click();

    const verifiedDialog = admin.getByRole("dialog");
    await expect(
      verifiedDialog.getByRole("heading", {
        name: "Xác nhận tiền hoàn đã được gửi?",
      }),
    ).toBeVisible();
    const confirmVerified = verifiedDialog.getByRole("button", {
      name: "Xác nhận đã gửi",
    });
    await expect(confirmVerified).toBeDisabled();
    await verifiedDialog
      .getByLabel(/Kết quả kiểm tra/)
      .fill("Sao kê ngân hàng đã ghi có ngày 12/12");
    await confirmVerified.click();
    await expect(verifiedDialog).toBeHidden();

    expect(be.refund).toMatchObject({
      status: "REFUNDED",
      receiptStatus: "NOT_RECEIVED",
      disputeResolution: "VERIFIED_SENT",
      disputeNote: "Sao kê ngân hàng đã ghi có ngày 12/12",
    });
    expect(be.notifications).toContainEqual(
      expect.objectContaining({
        to: "PATIENT",
        type: "REFUND_DISPUTE_VERIFIED",
      }),
    );
    await expect(refundRow(admin)).toContainText("Đã kiểm tra: tiền đã gửi");
    await expect(refundRow(admin)).toContainText(
      "Sao kê ngân hàng đã ghi có ngày 12/12",
    );
    await expect(
      refundRow(admin).getByRole("button", {
        name: "Đã kiểm tra, tiền đã gửi",
      }),
    ).toHaveCount(0);

    await patient.reload();
    await expect(
      patient.getByText(
        /Bạn đã báo chưa nhận được tiền; phòng khám sẽ kiểm tra và liên hệ với bạn\./,
      ),
    ).toBeVisible();
    await expect(
      patient.getByRole("button", { name: "Đã nhận được tiền" }),
    ).toHaveCount(0);
  });
});
