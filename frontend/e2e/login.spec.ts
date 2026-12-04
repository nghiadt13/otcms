import { expect, test } from "@playwright/test";

test("đăng nhập yêu cầu email và mật khẩu", async ({ page }) => {
  await page.goto("login");
  await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.getByText("Nhập email.")).toBeVisible();
  await expect(page.getByText("Nhập mật khẩu.")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});
