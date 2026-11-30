import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChangePasswordScreen } from "./ChangePasswordScreen";

const api = vi.hoisted(() => ({ changeFirstLoginPassword: vi.fn() }));
vi.mock("@/lib/auth/changePasswordApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/changePasswordApi")>()),
  ...api,
}));

const POLICY_MESSAGE =
  "Mật khẩu mới cần 8–64 ký tự, có ít nhất một chữ cái và một chữ số.";

function submitWithNewPassword(next: string, confirm = next) {
  const { container } = render(<ChangePasswordScreen />);
  const form = container.querySelector("form") as HTMLFormElement;
  fireEvent.change(form.querySelector('input[name="current"]')!, {
    target: { value: "MatKhauCu1" },
  });
  fireEvent.change(form.querySelector('input[name="next"]')!, {
    target: { value: next },
  });
  fireEvent.change(form.querySelector('input[name="confirm"]')!, {
    target: { value: confirm },
  });
  fireEvent.submit(form);
}

beforeEach(() => {
  api.changeFirstLoginPassword.mockReset();
});

describe("ChangePasswordScreen", () => {
  it("từ chối mật khẩu chỉ có chữ dù dài 12 ký tự (thiếu chữ số)", async () => {
    submitWithNewPassword("abcdefghijkl");

    expect(await screen.findByText(POLICY_MESSAGE)).toBeInTheDocument();
    expect(api.changeFirstLoginPassword).not.toHaveBeenCalled();
  });

  it("nhận mật khẩu 8 ký tự có chữ và số, đúng chuẩn BE", async () => {
    api.changeFirstLoginPassword.mockResolvedValue(undefined);
    submitWithNewPassword("Abcdef12");

    await waitFor(() =>
      expect(api.changeFirstLoginPassword).toHaveBeenCalledWith(
        "MatKhauCu1",
        "Abcdef12",
      ),
    );
  });

  it("báo lỗi khi mật khẩu dưới 8 ký tự", async () => {
    submitWithNewPassword("Abc1");

    expect(await screen.findByText(POLICY_MESSAGE)).toBeInTheDocument();
    expect(api.changeFirstLoginPassword).not.toHaveBeenCalled();
  });
});
