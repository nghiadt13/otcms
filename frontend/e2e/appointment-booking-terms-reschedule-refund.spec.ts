import { expect, test, type Page } from "@playwright/test";

function formatLocalDate(offsetDays: number, base = new Date()): string {
  const d = new Date(base.getTime() + offsetDays * 86_400_000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function nextWeekdayDate(targetIsoDow: number): string {
  // 1 = Monday .. 7 = Sunday; pick a future date >= 2 days ahead on that weekday
  for (let i = 2; i <= 14; i++) {
    const iso = formatLocalDate(i);
    const [y, m, d] = iso.split("-").map(Number);
    const dow = ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1;
    if (dow === targetIsoDow) return iso;
  }
  return formatLocalDate(3);
}

async function setupPatientPortalApi(
  page: Page,
  options: {
    appointmentStartDate?: string;
    examFeePaid?: boolean;
    sessionLimitError?: boolean;
    rescheduleSlotsByDate?: Record<string, unknown[]>;
  } = {},
) {
  const fridayDate = options.appointmentStartDate ?? nextWeekdayDate(5);
  const bookingDate = formatLocalDate(2);
  const slot = {
    serviceId: "svc-exam",
    doctorId: "doctor-1",
    doctorDisplayName: "BS. Trần Minh Khang",
    startTime: `${bookingDate}T09:00:00+07:00`,
    endTime: `${bookingDate}T09:30:00+07:00`,
    occupiedUntil: `${bookingDate}T09:30:00+07:00`,
    shiftId: "shift-1",
    shiftStartsAt: `${bookingDate}T08:00:00+07:00`,
    shiftEndsAt: `${bookingDate}T12:00:00+07:00`,
  };

  let appointment = {
    id: "apt-e2e-1",
    patientProfileId: "profile-1",
    serviceId: "svc-exam",
    serviceName: "Khám chuyên khoa Chấn thương Chỉnh hình",
    servicePrice: 250000,
    doctorId: "doctor-1",
    doctorDisplayName: "BS. Trần Minh Khang",
    status: "CONFIRMED",
    bookingSource: "PATIENT_ONLINE",
    purpose: "Đau khớp gối",
    startTime: `${fridayDate}T16:30:00+07:00`,
    endTime: `${fridayDate}T17:00:00+07:00`,
    durationMinutes: 30,
    bufferMinutes: 0,
    examFeePaid: options.examFeePaid ?? true,
    examFeeStatus: options.examFeePaid === false ? "PENDING_PAYMENT" : "PAID",
    patientRescheduleCount: 0,
    maxPatientReschedules: 2,
    remainingReschedules: 2,
    doctorUnavailable: false,
    refundEligible: false,
    refund: null as null | Record<string, unknown>,
  };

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
      "access-control-allow-headers":
        "authorization,content-type,x-csrf-token,idempotency-key",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });

    const ok = (json: unknown, status = 200) =>
      route.fulfill({ status, headers, json });

    if (url.pathname === "/api/auth/csrf") return ok({ csrfToken: "csrf-e2e" });
    if (url.pathname === "/api/auth/refresh")
      return ok({
        accessToken: "token-e2e",
        expiresIn: 3600,
        accountId: "acc-1",
        accountType: "PATIENT",
      });
    if (url.pathname === "/api/v1/me")
      return ok({
        id: "acc-1",
        kind: "PATIENT",
        accountType: "PATIENT",
        email: "patient@example.com",
        displayName: "Nguyễn Minh Anh",
        role: "PATIENT",
        status: "ACTIVE",
        username: "patient",
      });
    if (url.pathname === "/api/v1/me/patient-profiles")
      return ok({
        items: [
          {
            patientProfileId: "profile-1",
            fullName: "Nguyễn Minh Anh",
            dateOfBirth: "1992-05-10",
            gender: "FEMALE",
            relationship: "SELF",
            linkStatus: "CONFIRMED",
          },
        ],
      });
    if (url.pathname === "/api/v1/me/patient-profile")
      return ok({
        patientProfileId: "profile-1",
        fullName: "Nguyễn Minh Anh",
        dateOfBirth: "1992-05-10",
        gender: "FEMALE",
        phoneCanonical: "0900000001",
        address: "Hà Nội",
        nationalId: "012345678901",
        version: 1,
      });
    if (url.pathname === "/api/v1/me/notifications/unread-count")
      return ok({ unreadCount: 0 });
    if (url.pathname === "/api/v1/clinic-services")
      return ok({
        items: [
          {
            id: "svc-exam",
            name: "Khám chuyên khoa Chấn thương Chỉnh hình",
            type: "EXAMINATION",
            price: 250000,
            durationMinutes: 30,
            bufferMinutes: 0,
            onlineBookable: true,
            active: true,
          },
        ],
      });
    if (url.pathname === "/api/v1/staff-profiles/booking-doctors")
      return ok({
        items: [
          {
            doctorProfileId: "doctor-1",
            displayName: "BS. Trần Minh Khang",
            specialties: "Chấn thương Chỉnh hình",
            publiclyVisible: true,
            acceptingNewBookings: true,
          },
        ],
      });
    if (url.pathname === "/api/v1/appointments/availability")
      return ok({ slots: [slot] });

    if (
      url.pathname === "/api/v1/appointments" &&
      request.method() === "POST"
    ) {
      if (options.sessionLimitError) {
        return ok(
          {
            error: {
              code: "PATIENT_SESSION_BOOKING_LIMIT",
              message: "Session limit reached",
            },
          },
          409,
        );
      }
      return ok(
        {
          ...appointment,
          id: "apt-new-1",
          startTime: slot.startTime,
          endTime: slot.endTime,
          examFeePaid: false,
          examFeeStatus: "PENDING_PAYMENT",
        },
        201,
      );
    }

    if (url.pathname === "/api/v1/billing/appointments/apt-new-1/invoice") {
      return ok({
        invoiceId: "inv-1",
        status: "OPEN",
        totalAmount: 250000,
        paidAmount: 0,
        remainingAmount: 250000,
        items: [],
      });
    }

    if (url.pathname === "/api/v1/billing/invoices/inv-1/payos") {
      return ok({
        paymentAttemptId: "attempt-1",
        checkoutUrl: "https://pay.payos.vn/web/mock",
        qrCode: "000201010212",
        orderCode: 123456,
        amount: 250000,
        status: "PENDING",
      });
    }

    if (url.pathname === `/api/v1/appointments/${appointment.id}`)
      return ok(appointment);

    if (
      url.pathname ===
      `/api/v1/appointments/${appointment.id}/reschedule-availability`
    ) {
      const from = url.searchParams.get("from") ?? "";
      return ok({
        slots: options.rescheduleSlotsByDate?.[from] ?? [],
      });
    }

    if (
      url.pathname === `/api/v1/appointments/${appointment.id}/reschedule` &&
      request.method() === "PATCH"
    ) {
      const body = request.postDataJSON() as {
        startTime: string;
        doctorId?: string;
      };
      appointment = {
        ...appointment,
        startTime: body.startTime,
        endTime: body.startTime,
        patientRescheduleCount: appointment.patientRescheduleCount + 1,
        remainingReschedules: Math.max(0, appointment.remainingReschedules - 1),
      };
      return ok(appointment);
    }

    if (
      url.pathname ===
        `/api/v1/appointments/${appointment.id}/unavailability-refund` &&
      request.method() === "POST"
    ) {
      appointment = {
        ...appointment,
        status: "CANCELLED",
        refund: {
          method: "COUNTER",
          status: "REFUND_PENDING",
          pickupDate: formatLocalDate(3),
          bankShortName: null,
          maskedAccountNumber: null,
          receiptStatus: null,
        },
      };
      return route.fulfill({ status: 204, headers });
    }

    return ok({ items: [] });
  });
}

test.describe("Đặt lịch, Điều khoản bước 5, Đổi lịch trong tuần & Hoàn tiền", () => {
  test("Bước 5: bấm Thanh toán ngay phải hiện Điều khoản thanh toán mới trước khi sang payOS", async ({
    page,
  }) => {
    await setupPatientPortalApi(page, { examFeePaid: false });
    await page.goto("portal/appointments/new");

    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await page.getByText("Khám chuyên khoa Chấn thương Chỉnh hình").click();
    await page.getByText("BS. Trần Minh Khang").click();
    await page.getByRole("button", { name: "09:00" }).click();
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await page.getByLabel("Lý do khám").fill("Đau đầu gối");
    await page.getByRole("button", { name: "Đặt lịch khám" }).click();

    await page.getByRole("button", { name: "Thanh toán ngay" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Điều khoản thanh toán");
    await expect(dialog).toContainText(
      "1 ca sáng trước 12:00 và 1 ca chiều từ 12:00",
    );
    await expect(dialog).toContainText("cùng tuần lịch (Thứ 2–Chủ nhật)");

    const agreeBtn = dialog.getByRole("button", {
      name: "Đồng ý và thanh toán",
    });
    await expect(agreeBtn).toBeDisabled();
    await dialog.getByRole("checkbox").click();
    await expect(agreeBtn).toBeEnabled();
    await agreeBtn.click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText(/QR|payOS|Thanh toán/i).first()).toBeVisible();
  });

  test("Hiển thị đúng thông báo khi vượt giới hạn 1 ca sáng / 1 ca chiều trong ngày", async ({
    page,
  }) => {
    await setupPatientPortalApi(page, { sessionLimitError: true });
    await page.goto("portal/appointments/new");

    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await page.getByText("Khám chuyên khoa Chấn thương Chỉnh hình").click();
    await page.getByText("BS. Trần Minh Khang").click();
    await page.getByRole("button", { name: "09:00" }).click();
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await page.getByLabel("Lý do khám").fill("Đau vai");
    await page.getByRole("button", { name: "Đặt lịch khám" }).click();

    await expect(
      page.getByText(
        "Mỗi bệnh nhân chỉ được đặt tối đa 1 lịch ca sáng (trước 12:00) và 1 lịch ca chiều (từ 12:00) trong cùng một ngày.",
      ),
    ).toBeVisible();
  });

  test("Đổi lịch bị khóa cứng trong tuần (T2-CN), Thứ 6 cuối ngày hết ca hướng dẫn hủy để hoàn tiền", async ({
    page,
  }) => {
    const fridayDate = nextWeekdayDate(5);
    const saturdayDate = formatLocalDate(
      1,
      new Date(`${fridayDate}T00:00:00+07:00`),
    );
    const nextMondayDate = formatLocalDate(
      3,
      new Date(`${fridayDate}T00:00:00+07:00`),
    );

    await setupPatientPortalApi(page, {
      appointmentStartDate: fridayDate,
      examFeePaid: true,
      rescheduleSlotsByDate: {
        [saturdayDate]: [],
      },
    });

    await page.goto("portal/appointments/apt-e2e-1");
    await page.getByRole("button", { name: "Đổi lịch hẹn" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    // Chọn Thứ 7 trong tuần nhưng hết ca -> hiện hướng dẫn hủy lịch hoàn phí
    await dialog.locator('input[type="date"]').fill(saturdayDate);
    await expect(
      dialog.getByText(/Không còn khung giờ trống trong tuần này/),
    ).toBeVisible();

    // Chọn Thứ 2 tuần sau -> báo lỗi khóa cứng trong tuần
    await dialog.locator('input[type="date"]').fill(nextMondayDate);
    await expect(
      dialog.getByText(
        /Chỉ hỗ trợ đổi lịch trong cùng tuần lịch \(Thứ 2–Chủ nhật\)/,
      ),
    ).toBeVisible();
  });

  test("Lịch đã thanh toán còn >= 2h: bấm Hủy lịch hẹn mở thẳng hộp thoại chọn hoàn tiền", async ({
    page,
  }) => {
    const fridayDate = nextWeekdayDate(5);
    const nextWeekday = nextWeekdayDate(2);
    await setupPatientPortalApi(page, {
      appointmentStartDate: fridayDate,
      examFeePaid: true,
    });

    await page.goto("portal/appointments/apt-e2e-1");
    await page.getByRole("button", { name: "Hủy lịch hẹn" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/hoàn tiền/i);

    await dialog.getByRole("button", { name: /Nhận tại phòng khám/i }).click();
    await dialog.locator('input[type="date"]').fill(nextWeekday);
    await dialog
      .locator(
        'button[type="submit"], button:has-text("Xác nhận"), button:has-text("Gửi")',
      )
      .first()
      .click();

    await expect(page.getByText("Đã hủy")).toBeVisible();
  });
});
