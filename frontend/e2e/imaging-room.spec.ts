import { expect, test, type Page } from "@playwright/test";

const services = [
  { id: "xray", name: "X-quang", type: "IMAGING", active: true },
  { id: "ct", name: "CT", type: "IMAGING", active: true },
  { id: "mri", name: "MRI", type: "IMAGING", active: true },
];

async function setupRoomApi(page: Page) {
  let room = {
    id: "room-1",
    roomCode: "CDHA-01",
    displayLabel: "CĐHA-01",
    type: "IMAGING",
    description: "",
    capabilities: ["IMAGING_ROOM"],
    supportedServiceIds: ["xray", "ct"],
    active: false,
  };
  const writes: {
    method: string;
    serviceIds: string[];
    displayLabel: string;
  }[] = [];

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
    const respond = (json: unknown, status = 200) =>
      route.fulfill({ status, headers, json });

    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    if (url.pathname === "/api/auth/csrf")
      return respond({ csrfToken: "test-csrf" });
    if (url.pathname === "/api/auth/refresh")
      return respond({
        accessToken: "test-token",
        expiresIn: 3600,
        accountId: "admin",
        accountType: "ADMIN",
      });
    if (url.pathname === "/api/v1/me")
      return respond({
        id: "admin",
        kind: "STAFF",
        displayName: "Quản trị viên",
        role: "ADMIN",
        accountType: "ADMIN",
        status: "ACTIVE",
        username: "admin",
        mustChangePassword: false,
      });
    if (url.pathname === "/api/v1/admin/clinic-services/room-options")
      return respond({
        items: services.filter(
          (s) =>
            !url.searchParams.get("type") ||
            s.type === url.searchParams.get("type"),
        ),
      });
    if (
      url.pathname === "/api/v1/admin/visit-rooms" &&
      request.method() === "GET"
    )
      return respond({ items: [room] });
    if (
      url.pathname.startsWith("/api/v1/admin/visit-rooms") &&
      ["POST", "PUT"].includes(request.method())
    ) {
      const body = request.postDataJSON() as {
        serviceIds: string[];
        displayLabel: string;
        roomCode?: string;
        description: string;
      };
      writes.push({
        method: request.method(),
        serviceIds: body.serviceIds,
        displayLabel: body.displayLabel,
      });
      if (body.serviceIds.length !== 1)
        return respond({ error: { code: "VALIDATION_FAILED" } }, 400);
      room = {
        ...room,
        displayLabel: body.displayLabel,
        roomCode: body.roomCode ?? room.roomCode,
        description: body.description,
        supportedServiceIds: body.serviceIds,
      };
      return respond(room);
    }
    return respond({ error: "Unexpected test API request" }, 404);
  });
  await page.goto("admin/rooms");
  await expect(
    page.getByRole("heading", { name: "Phòng và quầy" }),
  ).toBeVisible();
  return writes;
}

test("tạo phòng chẩn đoán hình ảnh chỉ gửi một dịch vụ", async ({ page }) => {
  const writes = await setupRoomApi(page);
  await page.getByRole("button", { name: "Thêm phòng hoặc quầy" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên hoặc mã phòng").fill("CDHA-MOI");
  await dialog.getByLabel("Loại phòng").selectOption("IMAGING");
  await dialog.getByRole("checkbox", { name: "X-quang" }).check();
  await dialog.getByRole("checkbox", { name: "CT" }).check();
  await expect(
    dialog.getByRole("checkbox", { name: "X-quang" }),
  ).not.toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "CT" })).toBeChecked();
  await dialog.getByRole("button", { name: "Thêm phòng", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([
    { method: "POST", serviceIds: ["ct"], displayLabel: "CDHA-MOI" },
  ]);
});

test("sửa phòng cũ phải chọn lại một dịch vụ trước khi lưu", async ({
  page,
}) => {
  const writes = await setupRoomApi(page);
  await page.getByRole("button", { name: "Sửa phòng CĐHA-01" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("checkbox", { name: "X-quang" })).toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "CT" })).toBeChecked();
  const name = dialog.getByLabel("Tên hoặc mã phòng");
  await expect(name).toBeEnabled();
  await name.fill("CDHA-01-SUA");
  await dialog.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(dialog.getByText(/chỉ được gắn một dịch vụ/)).toBeVisible();
  expect(writes).toEqual([]);
  await dialog.getByRole("checkbox", { name: "MRI" }).check();
  await expect(
    dialog.getByRole("checkbox", { name: "X-quang" }),
  ).not.toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "CT" })).not.toBeChecked();
  await dialog.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([
    { method: "PUT", serviceIds: ["mri"], displayLabel: "CDHA-01-SUA" },
  ]);
});
