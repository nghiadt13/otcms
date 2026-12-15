import { expect, test, type Page } from "@playwright/test";

function shiftIsoDate(base: string, days: number): string {
  const [y, m, d] = base.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

const TODAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
}).format(new Date());
const TOMORROW = shiftIsoDate(TODAY, 1);
const BEYOND_WEEK = shiftIsoDate(TODAY, 8);

async function setupRescheduleApi(page: Page) {
  const rescheduledPayloads: Array<{
    appointmentId: string;
    doctorId: string;
    startTime: string;
    reason: string;
  }> = [];

  let appointments = [
    {
      id: "apt-noshow-paid",
      patientProfileId: "pat-1",
      patientCode: "BN-000101",
      patientName: "Nguyễn Văn An",
      serviceId: "svc-1",
      serviceName: "Khám chuyên khoa Chấn thương Chỉnh hình",
      servicePrice: 200_000,
      doctorId: "doc-1",
      doctorDisplayName: "BS. Nguyễn Văn Xuân",
      status: "NO_SHOW",
      startTime: `${TODAY}T08:00:00+07:00`,
      endTime: `${TODAY}T08:30:00+07:00`,
      visitId: null,
      examFeePaid: true,
      receptionQueueNumber: 1,
    },
    {
      id: "apt-checkedin",
      patientProfileId: "pat-2",
      patientCode: "BN-000102",
      patientName: "Trần Thị Bình",
      serviceId: "svc-1",
      serviceName: "Khám chuyên khoa Chấn thương Chỉnh hình",
      servicePrice: 200_000,
      doctorId: "doc-1",
      doctorDisplayName: "BS. Nguyễn Văn Xuân",
      status: "CHECKED_IN",
      startTime: `${TODAY}T09:00:00+07:00`,
      endTime: `${TODAY}T09:30:00+07:00`,
      visitId: "visit-2",
      examFeePaid: true,
      receptionQueueNumber: 2,
    },
  ];

  let examQueueItems = [
    {
      visitId: "visit-2",
      appointmentId: "apt-checkedin",
      patientProfileId: "pat-2",
      patientName: "Trần Thị Bình",
      doctorProfileId: "doc-1",
      doctorName: "BS. Nguyễn Văn Xuân",
      roomId: "room-101",
      roomLabel: "Phòng 101",
      serviceId: "svc-1",
      queueNumber: 1,
      examStatus: "WAITING",
      source: "SCHEDULED",
    },
    {
      visitId: "visit-review",
      appointmentId: "apt-review",
      patientProfileId: "pat-3",
      patientName: "Lê Văn Cường",
      doctorProfileId: "doc-1",
      doctorName: "BS. Nguyễn Văn Xuân",
      roomId: "room-101",
      roomLabel: "Phòng 101",
      serviceId: "svc-1",
      queueNumber: 2,
      examStatus: "WAITING",
      source: "SCHEDULED",
    },
  ];

  let roomEntries = [
    {
      id: "entry-exam",
      visitId: "visit-2",
      queueNumber: 1,
      stage: "EXAM",
      status: "WAITING",
      sortOrder: 1000,
    },
    {
      id: "entry-review",
      visitId: "visit-review",
      queueNumber: 2,
      stage: "RESULT_REVIEW",
      status: "WAITING",
      sortOrder: 2000,
    },
  ];

  await page.addInitScript(() => {
    localStorage.setItem("otcms.auth.hasSession", "1");
  });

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
        accessToken: "e2e-token",
        expiresIn: 3600,
        accountId: "rec-1",
        accountType: "RECEPTIONIST",
      });
    }
    if (url.pathname === "/api/v1/me") {
      return respond({
        id: "rec-1",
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
    if (url.pathname.endsWith("/reschedule-availability")) {
      const fromDate = url.searchParams.get("from") || TODAY;
      return respond({
        slots: [
          {
            doctorId: "doc-2",
            doctorDisplayName: "BS. Trần Minh Khang",
            startTime: `${fromDate}T10:00:00+07:00`,
            endTime: `${fromDate}T10:30:00+07:00`,
          },
        ],
      });
    }
    if (
      url.pathname.match(/^\/api\/v1\/appointments\/[^/]+\/reschedule$/) &&
      request.method() === "PATCH"
    ) {
      const appointmentId = url.pathname.split("/")[4];
      const body = request.postDataJSON() as {
        doctorId: string;
        startTime: string;
        reason: string;
      };
      rescheduledPayloads.push({ appointmentId, ...body });
      appointments = appointments.map((apt) =>
        apt.id === appointmentId
          ? {
              ...apt,
              status: "CONFIRMED",
              visitId: null,
              doctorId: body.doctorId,
              doctorDisplayName: "BS. Trần Minh Khang",
              startTime: body.startTime,
            }
          : apt,
      );
      if (appointmentId === "apt-checkedin") {
        examQueueItems = examQueueItems.filter((i) => i.visitId !== "visit-2");
        roomEntries = roomEntries.filter((e) => e.visitId !== "visit-2");
      }
      return respond(
        appointments.find((apt) => apt.id === appointmentId) ?? {},
      );
    }
    if (url.pathname === "/api/v1/exam-queue") {
      return respond({ items: examQueueItems });
    }
    if (url.pathname === "/api/v1/queue/rooms/room-101") {
      return respond(roomEntries);
    }
    if (url.pathname === "/api/v1/staff/rooms") {
      return respond({ items: [] });
    }
    return respond({});
  });

  return {
    getRescheduledPayloads: () => rescheduledPayloads,
  };
}

test.describe("Lễ tân dời lịch trong phạm vi 7 ngày", () => {
  test("màn Lịch hẹn: cho phép đổi giờ lịch NO_SHOW đã thanh toán và chặn chọn quá 7 ngày", async ({
    page,
  }) => {
    const tracker = await setupRescheduleApi(page);
    await page.goto("reception/appointments");

    const row = page.locator("tr", { hasText: "Nguyễn Văn An" });
    await expect(row).toBeVisible();
    await expect(row).toContainText("Đã thanh toán");
    await row.getByRole("button", { name: "Chi tiết" }).click();

    const detailSection = page.getByRole("region", {
      name: "Chi tiết lịch hẹn",
    });
    await expect(detailSection).toBeVisible();
    await expect(detailSection).toContainText("Phí khám");
    await expect(detailSection).toContainText("Đã thanh toán");
    await expect(
      detailSection.getByRole("button", { name: "Đổi lịch hẹn" }),
    ).toBeVisible();
    await expect(
      detailSection.getByRole("link", { name: "Tiếp nhận" }),
    ).toBeVisible();
    await expect(
      detailSection.getByRole("button", { name: "Hủy lịch" }),
    ).not.toBeVisible();

    await detailSection.getByRole("button", { name: "Đổi lịch hẹn" }).click();

    await expect(page.getByRole("dialog")).toHaveCount(1);
    const rescheduleDialog = page.getByRole("dialog", { name: "Đổi lịch hẹn" });
    const dateInput = rescheduleDialog.getByLabel("Ngày khám");
    await dateInput.fill(BEYOND_WEEK);
    await expect(
      rescheduleDialog.getByText(
        "Chỉ hỗ trợ dời lịch trong phạm vi tối đa 7 ngày kể từ hôm nay.",
      ),
    ).toBeVisible();
    await expect(
      rescheduleDialog.getByRole("button", { name: "Xác nhận" }),
    ).toBeDisabled();

    await dateInput.fill(TOMORROW);
    await rescheduleDialog
      .getByRole("group", { name: "Giờ khám" })
      .getByRole("button")
      .first()
      .click();
    await rescheduleDialog
      .getByLabel("Lý do đổi giờ")
      .fill("Bệnh nhân báo bận đột xuất");
    await rescheduleDialog.getByRole("button", { name: "Xác nhận" }).click();

    await expect.poll(() => tracker.getRescheduledPayloads().length).toBe(1);
    expect(tracker.getRescheduledPayloads()[0]).toMatchObject({
      appointmentId: "apt-noshow-paid",
      doctorId: "doc-2",
      startTime: `${TOMORROW}T10:00:00+07:00`,
      reason: "Bệnh nhân báo bận đột xuất",
    });
  });

  test("màn Hàng chờ khám: lượt Khám mới có nút Dời lịch, lượt Đọc kết quả không có Dời lịch", async ({
    page,
  }) => {
    const tracker = await setupRescheduleApi(page);
    await page.goto("reception/queues");

    const waitingTable = page.getByRole("table", {
      name: "Hàng chờ ở Phòng 101",
    });
    await expect(waitingTable).toBeVisible();

    const examRow = waitingTable.locator("tr", { hasText: "Trần Thị Bình" });
    await expect(
      examRow.getByRole("button", { name: "Dời lịch" }),
    ).toBeVisible();

    const reviewRow = waitingTable.locator("tr", { hasText: "Lê Văn Cường" });
    await expect(
      reviewRow.getByRole("button", { name: "Dời lịch" }),
    ).toHaveCount(0);

    await examRow.getByRole("button", { name: "Dời lịch" }).click();
    const rescheduleDialog = page.getByRole("dialog", { name: "Đổi lịch hẹn" });
    await rescheduleDialog.getByLabel("Ngày khám").fill(TOMORROW);
    await rescheduleDialog
      .getByRole("group", { name: "Giờ khám" })
      .getByRole("button")
      .first()
      .click();
    await rescheduleDialog
      .getByLabel("Lý do đổi giờ")
      .fill("Bác sĩ có việc đột xuất, bệnh nhân chọn dời lịch");
    await rescheduleDialog.getByRole("button", { name: "Xác nhận" }).click();

    await expect.poll(() => tracker.getRescheduledPayloads().length).toBe(1);
    expect(tracker.getRescheduledPayloads()[0]).toMatchObject({
      appointmentId: "apt-checkedin",
      doctorId: "doc-2",
      startTime: `${TOMORROW}T10:00:00+07:00`,
      reason: "Bác sĩ có việc đột xuất, bệnh nhân chọn dời lịch",
    });
    await expect(
      waitingTable.locator("tr", { hasText: "Trần Thị Bình" }),
    ).toHaveCount(0);
  });

  test("màn Lịch hẹn: chặn gửi PATCH khi để trống lý do đổi giờ", async ({
    page,
  }) => {
    const tracker = await setupRescheduleApi(page);
    await page.goto("reception/appointments");

    const row = page.locator("tr", { hasText: "Nguyễn Văn An" });
    await row.getByRole("button", { name: "Chi tiết" }).click();

    const detailSection = page.getByRole("region", {
      name: "Chi tiết lịch hẹn",
    });
    await detailSection.getByRole("button", { name: "Đổi lịch hẹn" }).click();

    const rescheduleDialog = page.getByRole("dialog", { name: "Đổi lịch hẹn" });
    await rescheduleDialog.getByLabel("Ngày khám").fill(TOMORROW);
    await rescheduleDialog
      .getByRole("group", { name: "Giờ khám" })
      .getByRole("button")
      .first()
      .click();

    const confirmButton = rescheduleDialog.getByRole("button", {
      name: "Xác nhận",
    });
    await expect(confirmButton).toBeDisabled();
    await rescheduleDialog.getByLabel("Lý do đổi giờ").fill("   ");
    await expect(confirmButton).toBeDisabled();
    expect(tracker.getRescheduledPayloads()).toHaveLength(0);
  });
});
