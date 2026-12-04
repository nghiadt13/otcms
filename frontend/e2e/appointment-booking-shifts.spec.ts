import { expect, test, type Page } from "@playwright/test";

const slot = {
  serviceId: "svc-exam",
  doctorId: "doctor-1",
  doctorDisplayName: "Bác sĩ Minh",
  startTime: "2026-12-10T02:00:00Z",
  endTime: "2026-12-10T02:30:00Z",
  occupiedUntil: "2026-12-10T02:30:00Z",
  shiftId: "shift-published-1",
  shiftStartsAt: "2026-12-10T01:00:00Z",
  shiftEndsAt: "2026-12-10T05:00:00Z",
};

async function installApi(page: Page, accountType: "PATIENT" | "RECEPTIONIST") {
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
      "access-control-allow-headers":
        "authorization,content-type,x-csrf-token,idempotency-key",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });

    let json: unknown = { items: [] };
    if (url.pathname === "/api/auth/csrf") json = { csrfToken: "test-csrf" };
    else if (url.pathname === "/api/auth/refresh")
      json = {
        accessToken: "test-token",
        expiresIn: 3600,
        accountId: "account-1",
        accountType,
      };
    else if (url.pathname === "/api/v1/me")
      json = {
        id: "account-1",
        accountType,
        email: "test@example.com",
        displayName: "Nguyễn Minh Anh",
        role: accountType,
        status: "ACTIVE",
        username: "test",
      };
    else if (url.pathname === "/api/v1/me/patient-profiles")
      json = {
        items: [
          {
            patientProfileId: "profile-1",
            fullName: "Nguyễn Minh Anh",
            dateOfBirth: "1990-01-01",
            gender: "FEMALE",
            relationship: "SELF",
            linkStatus: "CONFIRMED",
          },
        ],
      };
    else if (url.pathname === "/api/v1/me/patient-profile")
      json = {
        patientProfileId: "profile-1",
        fullName: "Nguyễn Minh Anh",
        dateOfBirth: "1990-01-01",
        gender: "FEMALE",
        phoneCanonical: "0900000001",
        address: "Hà Nội",
        nationalId: "012345678901",
        version: 1,
      };
    else if (
      url.pathname === "/api/v1/clinic-services" ||
      url.pathname === "/api/v1/staff/clinic-services"
    )
      json = {
        items: [
          {
            id: "svc-exam",
            name: "Khám tổng quát",
            description: null,
            type: "EXAMINATION",
            price: 0,
            active: true,
          },
        ],
      };
    else if (url.pathname === "/api/v1/staff/appointments/availability")
      json = { slots: [slot] };
    else if (url.pathname === "/api/v1/patient-profiles" && url.search)
      json = {
        content: [
          {
            patientProfileId: "profile-1",
            fullName: "Nguyễn Minh Anh",
            phoneCanonical: "0900000001",
            dateOfBirth: "1990-01-01",
          },
        ],
      };
    else if (
      url.pathname === "/api/v1/appointments" &&
      request.method() === "GET"
    )
      json = { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };
    else if (url.pathname === "/api/v1/appointment-arrivals")
      json = {
        items: [],
        date: "2026-12-02",
        page: 0,
        size: 20,
        hasMore: false,
      };
    else if (
      url.pathname ===
      "/api/v1/patient-profiles/profile-1/reception-verification"
    )
      json = {
        patientProfileId: "profile-1",
        fullName: "Nguyễn Minh Anh",
        dateOfBirth: "1990-01-01",
      };
    else if (
      url.pathname === "/api/v1/reception/patients/profile-1/return-candidate"
    )
      json = null;
    else if (
      url.pathname === "/api/v1/appointments" &&
      request.method() === "POST"
    ) {
      const body = request.postDataJSON();
      json = {
        id: "appointment-1",
        patientProfileId: body.patientProfileId,
        serviceId: body.serviceId,
        doctorId: body.doctorId,
        startTime: body.startTime,
        status: "CONFIRMED",
      };
    } else if (
      url.pathname === "/api/v1/visits/walk-ins" &&
      request.method() === "POST"
    )
      json = {
        visitId: "visit-walkin-1",
        patientProfileId: "profile-1",
        priorAppointmentId: null,
        arrivedAt: "2026-12-02T03:00:00Z",
        examStatus: "WAITING",
        queueNumber: 1,
        doctorName: slot.doctorDisplayName,
        roomLabel: "Phòng 1",
        feeAmount: 0,
      };
    return route.fulfill({ status: 200, headers, json });
  });
}

test("patient booking sends the selected published shift with the slot", async ({
  page,
}) => {
  let published = false;
  let submitted: Record<string, unknown> | undefined;
  await installApi(page, "PATIENT");
  await page.route("**/api/v1/appointments/availability?*", async (route) => {
    const request = route.request();
    const headers = {
      "access-control-allow-origin":
        request.headers().origin || "http://localhost:3000",
      "access-control-allow-credentials": "true",
    };
    return route.fulfill({
      status: 200,
      headers,
      json: { slots: published ? [slot] : [] },
    });
  });
  await page.route("**/api/v1/appointments", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    submitted = route.request().postDataJSON();
    return route.fulfill({
      status: 201,
      headers: {
        "access-control-allow-origin":
          route.request().headers().origin || "http://localhost:3000",
        "access-control-allow-credentials": "true",
      },
      json: {
        id: "appointment-1",
        patientProfileId: "profile-1",
        serviceId: "svc-exam",
        doctorId: "doctor-1",
        startTime: slot.startTime,
        status: "CONFIRMED",
      },
    });
  });

  await page.goto("portal/appointments/new");
  await page.getByRole("radio", { name: /Nguyễn Minh Anh/ }).click();
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("radio", { name: /Khám tổng quát/ }).click();
  await expect(page.getByText("Hiện chưa có lịch khám phù hợp.")).toBeVisible();

  published = true;
  await page.reload();
  await page.getByRole("radio", { name: /Nguyễn Minh Anh/ }).click();
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("radio", { name: /Khám tổng quát/ }).click();
  await page.getByRole("radio", { name: "Bác sĩ Minh" }).click();
  await page.getByRole("button", { name: /10\/12/ }).click();
  await page.getByRole("button", { name: "09:00" }).click();
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("textbox", { name: "Lý do khám" }).fill("Đau lưng");
  await page.getByRole("button", { name: "Đặt lịch khám" }).click();

  await expect
    .poll(() => submitted)
    .toMatchObject({
      patientProfileId: "profile-1",
      serviceId: "svc-exam",
      doctorId: "doctor-1",
      shiftId: "shift-published-1",
      startTime: "2026-12-10T09:00:00+07:00",
    });
});

test("receptionist booking chooses shift before slot and sends its identity", async ({
  page,
}) => {
  let submitted: Record<string, unknown> | undefined;
  await installApi(page, "RECEPTIONIST");
  await page.route("**/api/v1/appointments", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    submitted = route.request().postDataJSON();
    return route.fulfill({
      status: 201,
      headers: {
        "access-control-allow-origin":
          route.request().headers().origin || "http://localhost:3000",
        "access-control-allow-credentials": "true",
      },
      json: {
        id: "appointment-1",
        patientProfileId: "profile-1",
        serviceId: "svc-exam",
        doctorId: "doctor-1",
        startTime: slot.startTime,
        status: "CONFIRMED",
      },
    });
  });

  await page.goto("reception/appointments");
  await page.getByRole("button", { name: "Đặt lịch hộ" }).click();
  await page.getByLabel("Tên hoặc số điện thoại").fill("Minh");
  await page.getByRole("button", { name: /Nguyễn Minh Anh/ }).click();
  await page.getByLabel("Dịch vụ khám").selectOption("svc-exam");
  await page.getByLabel("Ngày khám").fill("2026-12-10");
  await page.getByLabel("Bác sĩ").selectOption("doctor-1");
  await page.getByLabel("Ca đã công bố").selectOption("shift-published-1");
  await page
    .getByLabel("Khung giờ còn trống")
    .selectOption(slot.startTime + "|doctor-1|shift-published-1");
  await page.getByRole("button", { name: "Đặt lịch khám" }).click();

  await expect
    .poll(() => submitted)
    .toMatchObject({
      patientProfileId: "profile-1",
      serviceId: "svc-exam",
      doctorId: "doctor-1",
      shiftId: "shift-published-1",
      startTime: slot.startTime,
    });
});

test("walk-in uses a published shared slot and submits its exact shift and start", async ({
  page,
}) => {
  let submitted: Record<string, unknown> | undefined;
  await installApi(page, "RECEPTIONIST");
  await page.route("**/api/v1/visits/walk-ins", async (route) => {
    submitted = route.request().postDataJSON();
    return route.fulfill({
      status: 201,
      headers: {
        "access-control-allow-origin":
          route.request().headers().origin || "http://localhost:3000",
        "access-control-allow-credentials": "true",
      },
      json: {
        visitId: "visit-walkin-1",
        patientProfileId: "profile-1",
        priorAppointmentId: null,
        arrivedAt: "2026-12-02T03:00:00Z",
        examStatus: "WAITING",
        queueNumber: 1,
        doctorName: slot.doctorDisplayName,
        roomLabel: "Phòng 1",
        feeAmount: 0,
      },
    });
  });

  await page.goto("reception?patientId=profile-1");
  await page.getByRole("button", { name: "Xác minh hồ sơ bệnh nhân" }).click();
  await page.getByLabel("Dịch vụ khám").selectOption("svc-exam");
  await page.getByLabel("Bác sĩ còn slot hôm nay").selectOption("doctor-1");
  await page.getByLabel("Ca đã công bố").selectOption("shift-published-1");
  await page
    .getByLabel("Slot trống")
    .selectOption(slot.startTime + "|shift-published-1");
  await page.getByRole("button", { name: "Tạo lượt khám trực tiếp" }).click();

  await expect
    .poll(() => submitted)
    .toMatchObject({
      patientProfileId: "profile-1",
      serviceId: "svc-exam",
      doctorProfileId: "doctor-1",
      shiftId: "shift-published-1",
      startTime: slot.startTime,
    });
});
