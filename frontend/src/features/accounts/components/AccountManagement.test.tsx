import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetFakeAccountBackend } from "@/test/accountAdminFakeBackend";
import { AccountManagement } from "./AccountManagement";
import { formatAppMessage } from "@/lib/messages/appMessages";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

// Mock ở ranh giới HTTP: backend giả trả đúng JSON của BE (KAN-27 cho nhân viên).
vi.mock("@/lib/api/client", async (importOriginal) => {
  const fake = await import("@/test/accountAdminFakeBackend");
  return {
    ...(await importOriginal<typeof import("@/lib/api/client")>()),
    apiRequest: vi.fn(fake.fakeAccountApiRequest),
  };
});

const renderScreen = () =>
  render(
    <>
      <Toaster />
      <AccountManagement />
    </>,
  );

// Debounce 250 ms của ô tìm kiếm: để dư thời gian cho máy chậm.
const SLOW = { timeout: 4000 };
const loaded = () => screen.findByText(/Trang 1\/3/, undefined, SLOW);
const searchBox = () =>
  screen.getByRole("searchbox", { name: "Tìm tài khoản" });
async function search(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.click(searchBox());
  await user.paste(text);
}
beforeEach(() => resetFakeAccountBackend());

describe("AccountManagement", () => {
  it("mở ở tab Bệnh nhân: định danh là email, chưa có nút Tạo tài khoản", async () => {
    renderScreen();
    await loaded();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.getAllByText(/@mail\.vn$/).length).toBeGreaterThan(0);
    for (const name of [
      "Định danh",
      "Họ tên",
      "Loại tài khoản",
      "Trạng thái",
      "Ngày tạo",
    ])
      expect(screen.getByRole("columnheader", { name })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Tạo tài khoản" }),
    ).not.toBeInTheDocument();
  });

  it("trạng thái trống: bộ lọc không khớp", async () => {
    const user = userEvent.setup();
    renderScreen();
    await loaded();

    await search(user, "khong-co-ai");
    expect(
      await screen.findByText(
        "Không có tài khoản nào khớp bộ lọc. Bỏ bớt bộ lọc hoặc thử từ khóa khác.",
        undefined,
        SLOW,
      ),
    ).toBeInTheDocument();
  });

  it("lỗi tải (từ khóa quá dài) hiện thông báo và nút Thử lại", async () => {
    const user = userEvent.setup();
    renderScreen();
    await loaded();

    await search(user, "a".repeat(101));
    expect(
      await screen.findAllByText(formatAppMessage("MSG-54"), undefined, SLOW),
    ).not.toHaveLength(0);
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeInTheDocument();
  });

  it("đổi bộ lọc trạng thái thì về trang đầu", async () => {
    const user = userEvent.setup();
    renderScreen();
    await loaded();

    await user.click(screen.getByRole("button", { name: "Sau" }));
    expect(
      await screen.findByText(/Trang 2\/3/, undefined, SLOW),
    ).toBeInTheDocument();

    await user.click(
      within(screen.getByLabelText("Trạng thái")).getByText("Đã vô hiệu hóa"),
    );
    expect(
      await screen.findByText(/Trang 1\/1/, undefined, SLOW),
    ).toBeInTheDocument();
  });

  it("bệnh nhân: đổi trạng thái từ dòng bảng gọi endpoint bệnh nhân", async () => {
    const user = userEvent.setup();
    renderScreen();
    await loaded();
    await search(user, "lan.tran@");
    // Wait for the debounced search to replace the initial page before opening its row menu.
    await screen.findByText(/Trang 1\/1/, undefined, SLOW);
    const row = await screen.findByRole(
      "row",
      { name: /lan\.tran@mail\.vn/ },
      SLOW,
    );
    await user.click(
      within(row).getByRole("button", { name: "Vô hiệu hóa" }),
    );
    await user.click(
      screen.getAllByRole("button", { name: "Vô hiệu hóa" }).at(-1)!,
    );
    expect(
      (
        await screen.findAllByText(
          "Trạng thái tài khoản đã được cập nhật thành Đã vô hiệu hóa.",
        )
      ).length,
    ).toBeGreaterThan(0);
    await waitFor(() =>
      expect(
        within(screen.getByRole("row", { name: /lan.tran@mail.vn/ })).getByText(
          "Đã vô hiệu hóa",
        ),
      ).toBeInTheDocument(),
    );
  });
});
