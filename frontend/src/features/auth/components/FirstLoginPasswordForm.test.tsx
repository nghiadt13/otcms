import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { FirstLoginPasswordForm } from "./FirstLoginPasswordForm";

const change = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/authSession", () => ({
  getSession: () => Promise.resolve({ accountType: "ADMIN" }),
}));
vi.mock("../api/firstLoginPasswordApi", () => ({
  changeFirstLoginPassword: change,
  FirstLoginPasswordError: class extends Error {},
}));

beforeEach(() => change.mockReset());

it("báo sớm khi mật khẩu mới trùng mật khẩu khởi tạo, không gọi API", async () => {
  render(<FirstLoginPasswordForm />);
  await userEvent.type(
    await screen.findByLabelText(/^Mật khẩu khởi tạo/),
    "Password1",
  );
  await userEvent.type(screen.getByLabelText(/^Mật khẩu mới/), "Password1");
  await userEvent.type(
    screen.getByLabelText(/^Nhập lại mật khẩu mới/),
    "Password1",
  );
  await userEvent.click(screen.getByRole("button", { name: "Đổi mật khẩu" }));
  expect(
    await screen.findByText("Mật khẩu mới phải khác mật khẩu hiện tại."),
  ).toBeInTheDocument();
  expect(change).not.toHaveBeenCalled();
});
