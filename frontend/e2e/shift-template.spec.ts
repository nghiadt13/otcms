import { expect, test } from "@playwright/test";

const phase3Template = {
  id: "template-1",
  code: "MORNING",
  displayName: "Ca sáng",
  startsAtLocal: "07:00:00",
  endsAtLocal: "12:00:00",
  endDayOffset: 0,
  slotDurationMinutes: 30,
  endBufferMinutes: 30,
  active: true,
  version: 1,
};
const phase3Shift = {
  id: "shift-source",
  date: "2026-12-14",
  startTime: "07:00",
  endTime: "12:00",
  staffId: "staff-1",
  staffName: "Mai Nguyễn",
  role: "RECEPTIONIST",
  roomId: "room-1",
  roomName: "Quầy 1",
  roomCategory: "RECEPTION",
  allowedActions: ["edit", "delete"],
  templateId: "template-1",
};

async function setupPhase3Api(
  page: import("@playwright/test").Page,
  onBulk?: (body: Record<string, unknown>) => void,
  onCopy?: (body: Record<string, unknown>) => void,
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
      "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
      "access-control-allow-headers": "authorization,content-type,x-csrf-token",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    let json: unknown = { items: [] };
    if (url.pathname === "/api/auth/csrf") json = { csrfToken: "test-csrf" };
    else if (url.pathname === "/api/auth/refresh")
      json = {
        accessToken: "test-token",
        expiresIn: 3600,
        accountId: "admin",
        accountType: "ADMIN",
      };
    else if (url.pathname === "/api/v1/me")
      json = {
        id: "admin",
        kind: "STAFF",
        displayName: "Quản trị viên",
        role: "ADMIN",
        accountType: "ADMIN",
        status: "ACTIVE",
        username: "admin",
        mustChangePassword: false,
      };
    else if (url.pathname === "/api/v1/admin/shift-templates")
      json = { items: [phase3Template] };
    else if (url.pathname === "/api/v1/admin/staff-shifts/staff-options")
      json = {
        items: [
          { staffId: "staff-1", fullName: "Mai Nguyễn", role: "RECEPTIONIST" },
          { staffId: "staff-2", fullName: "An Trần", role: "LAB_TECHNICIAN" },
        ],
      };
    else if (url.pathname === "/api/v1/admin/doctor-profiles")
      json = { items: [] };
    else if (url.pathname === "/api/v1/admin/visit-rooms")
      json = {
        items: [
          {
            id: "room-1",
            roomCode: "Q1",
            displayLabel: "Quầy 1",
            type: "RECEPTION",
            active: true,
          },
        ],
      };
    else if (
      url.pathname === "/api/v1/admin/staff-shifts/bulk" &&
      request.method() === "POST"
    ) {
      onBulk?.(request.postDataJSON());
      json = { items: [], createdCount: 2, duplicateCount: 0 };
    } else if (
      url.pathname === "/api/v1/admin/staff-shifts/copy-week" &&
      request.method() === "POST"
    ) {
      onCopy?.(request.postDataJSON());
      json = { items: [], createdCount: 1, duplicateCount: 0 };
    } else if (url.pathname === "/api/v1/admin/staff-shifts")
      json = { items: [phase3Shift] };
    return route.fulfill({ status: 200, headers, json });
  });
}

test("admin edits a shift template and sends its version", async ({ page }) => {
  let saved: Record<string, unknown> | undefined;
  const template = {
    id: "template-1",
    code: "MORNING",
    displayName: "Ca sáng",
    startsAtLocal: "07:00:00",
    endsAtLocal: "12:00:00",
    endDayOffset: 0,
    slotDurationMinutes: 30,
    endBufferMinutes: 30,
    active: true,
    version: 1,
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
      "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
      "access-control-allow-headers": "authorization,content-type,x-csrf-token",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    let json: unknown = { items: [] };
    if (url.pathname === "/api/auth/csrf") json = { csrfToken: "test-csrf" };
    else if (url.pathname === "/api/auth/refresh")
      json = {
        accessToken: "test-token",
        expiresIn: 3600,
        accountId: "admin",
        accountType: "ADMIN",
      };
    else if (url.pathname === "/api/v1/me")
      json = {
        id: "admin",
        kind: "STAFF",
        displayName: "Quản trị viên",
        role: "ADMIN",
        accountType: "ADMIN",
        status: "ACTIVE",
        username: "admin",
        mustChangePassword: false,
      };
    else if (
      url.pathname.endsWith("/shift-templates") &&
      request.method() === "GET"
    )
      json = { items: [template] };
    else if (
      url.pathname.endsWith("/shift-templates/template-1") &&
      request.method() === "PUT"
    ) {
      saved = request.postDataJSON();
      json = { ...template, ...saved, version: 2 };
    }
    return route.fulfill({ status: 200, headers, json });
  });
  await page.goto("admin/staff-shifts");
  await page.getByRole("button", { name: "Cấu hình ca" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Ca sáng/ }).click();
  await expect(dialog.getByText("Tóm tắt giờ nhận lịch")).toBeVisible();
  await expect(dialog.getByText(/Ví dụ 30 phút/)).toBeVisible();
  await dialog.getByLabel("Bắt đầu").fill("07:30");
  await dialog.getByLabel("Kết thúc", { exact: true }).fill("00:30");
  await dialog.getByRole("button", { name: "Lưu 1 thay đổi" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Giờ kết thúc phải sau giờ bắt đầu",
  );
  expect(saved).toBeUndefined();
  await dialog.getByLabel("Kết thúc", { exact: true }).fill("11:30");
  await dialog.getByRole("button", { name: "Lưu 1 thay đổi" }).click();
  await expect(dialog.getByRole("status")).toHaveText("Đã lưu 1 cấu hình ca.");
  expect(saved).toMatchObject({
    startsAtLocal: "07:30",
    endsAtLocal: "11:30",
    endDayOffset: 0,
  });
});

test("admin assigns a shift using the selected template", async ({ page }) => {
  let submitted: Record<string, unknown> | undefined;
  const template = {
    id: "template-1",
    code: "MORNING",
    displayName: "Ca sáng",
    startsAtLocal: "07:00:00",
    endsAtLocal: "12:00:00",
    endDayOffset: 0,
    slotDurationMinutes: 30,
    endBufferMinutes: 30,
    active: true,
    version: 1,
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
      "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
      "access-control-allow-headers": "authorization,content-type,x-csrf-token",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    let json: unknown = { items: [] };
    if (url.pathname === "/api/auth/csrf") json = { csrfToken: "test-csrf" };
    else if (url.pathname === "/api/auth/refresh")
      json = {
        accessToken: "test-token",
        expiresIn: 3600,
        accountId: "admin",
        accountType: "ADMIN",
      };
    else if (url.pathname === "/api/v1/me")
      json = {
        id: "admin",
        kind: "STAFF",
        displayName: "Quản trị viên",
        role: "ADMIN",
        accountType: "ADMIN",
        status: "ACTIVE",
        username: "admin",
        mustChangePassword: false,
      };
    else if (url.pathname.endsWith("/shift-templates"))
      json = { items: [template] };
    else if (url.pathname.endsWith("/staff-options"))
      json = {
        items: [
          { staffId: "staff-1", fullName: "Mai Nguyễn", role: "RECEPTIONIST" },
        ],
      };
    else if (url.pathname.endsWith("/doctor-profiles")) json = { items: [] };
    else if (url.pathname.endsWith("/visit-rooms"))
      json = {
        items: [
          {
            id: "room-1",
            roomCode: "Q1",
            displayLabel: "Quầy 1",
            type: "RECEPTION",
            active: true,
          },
        ],
      };
    else if (
      url.pathname === "/api/v1/admin/staff-shifts" &&
      request.method() === "POST"
    ) {
      submitted = request.postDataJSON();
      json = {
        id: "shift-1",
        date: submitted?.date,
        startTime: submitted?.startTime,
        endTime: submitted?.endTime,
        staffId: "staff-1",
        staffName: "Mai Nguyễn",
        role: "RECEPTIONIST",
        roomId: "room-1",
        roomName: "Quầy 1",
        roomCategory: "RECEPTION",
        allowedActions: ["edit", "delete"],
        shiftTemplateId: submitted?.shiftTemplateId,
      };
    }
    return route.fulfill({ status: 200, headers, json });
  });

  await page.goto("admin/staff-shifts");
  await page.getByRole("button", { name: "Thêm ca", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const dateInput = dialog.getByLabel("Ngày");
  const today = await dateInput.inputValue();
  const [year, month, day] = today.split("-").map(Number);
  await dateInput.fill(
    new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10),
  );
  await dialog.getByRole("combobox", { name: "Nhân viên" }).click();
  await page
    .getByRole("listbox", { name: "Suggestions" })
    .getByText("Mai Nguyễn", { exact: true })
    .click();
  await dialog.getByLabel("Mẫu ca").selectOption("template-1");
  await dialog.getByRole("button", { name: "Lưu ca" }).click();

  await expect
    .poll(() => submitted)
    .toMatchObject({
      startTime: "07:00",
      endTime: "12:00",
      shiftTemplateId: "template-1",
    });
});

test("admin previews and assigns the selected shift on multiple dates", async ({
  page,
}) => {
  let submitted: Record<string, unknown> | undefined;
  await setupPhase3Api(page, (body) => {
    submitted = body;
  });
  await page.goto("admin/staff-shifts?date=2026-12-14&period=week");
  await page.getByRole("button", { name: "Xếp nhiều ngày" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Vai trò").selectOption("LAB_TECHNICIAN");
  await expect(
    dialog.getByLabel("Nhân viên").locator("option[value='staff-1']"),
  ).toHaveCount(0);
  await dialog.getByLabel("Nhân viên").selectOption("staff-2");
  await dialog.getByLabel("Vai trò").selectOption("RECEPTIONIST");
  await expect(dialog.getByLabel("Nhân viên")).toHaveValue("");
  await expect(
    dialog.getByLabel("Nhân viên").locator("option[value='staff-2']"),
  ).toHaveCount(0);
  await dialog.getByLabel("Nhân viên").selectOption("staff-1");
  await dialog.getByLabel("Phòng hoặc quầy").selectOption("room-1");
  await dialog.getByLabel("Mẫu ca").selectOption("template-1");
  await dialog.getByRole("checkbox", { name: "T2 14/12" }).check();
  await dialog.getByRole("checkbox", { name: "T4 16/12" }).check();
  await expect(dialog.getByText(/0 xung đột/)).toBeVisible();
  await dialog.getByRole("button", { name: "Xếp 2 ngày" }).click();
  await expect
    .poll(() => submitted)
    .toMatchObject({
      items: [
        {
          staffId: "staff-1",
          roomId: "room-1",
          date: "2026-12-14",
          shiftTemplateId: "template-1",
        },
        {
          staffId: "staff-1",
          roomId: "room-1",
          date: "2026-12-16",
          shiftTemplateId: "template-1",
        },
      ],
    });
});

test("admin previews and copies a week to another week", async ({ page }) => {
  let submitted: Record<string, unknown> | undefined;
  await setupPhase3Api(page, undefined, (body) => {
    submitted = body;
  });
  await page.goto("admin/staff-shifts?date=2026-12-14&period=week");
  await page.getByRole("button", { name: "Sao chép tuần" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/Sẽ sao chép 1 ca/)).toBeVisible();
  await dialog.getByRole("button", { name: "Sao chép tuần" }).click();
  await expect
    .poll(() => submitted)
    .toEqual({ sourceWeekStart: "2026-12-14", targetWeekStart: "2026-12-21" });
});

test("copy preview keeps the active portions of a cancelled shift", async ({
  page,
}) => {
  await setupPhase3Api(page);
  await page.route("**/api/v1/admin/staff-shifts?**", async (route) => {
    await route.fulfill({
      json: {
        items: [
          {
            ...phase3Shift,
            id: "a",
            originShiftId: "a",
            startTime: "07:00",
            endTime: "08:00",
            segmentStatus: "ACTIVE",
          },
          {
            ...phase3Shift,
            id: "b",
            originShiftId: "a",
            startTime: "08:00",
            endTime: "09:00",
            segmentStatus: "CANCELLED",
          },
          {
            ...phase3Shift,
            id: "c",
            originShiftId: "a",
            startTime: "09:00",
            endTime: "12:00",
            segmentStatus: "ACTIVE",
          },
        ],
      },
    });
  });
  await page.goto("admin/staff-shifts?date=2026-12-14&period=week");
  await page.getByRole("button", { name: "Sao chép tuần" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/Sẽ sao chép 2 ca/)).toBeVisible();
  await dialog.screenshot({ path: "test-results/shift-copy-preview.png" });
});
