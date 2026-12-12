import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { OtpInput } from "./otp-input";

function Harness({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="otp">Mã OTP</label>
      <OtpInput id="otp" onChange={setValue} value={value} />
    </>
  );
}

describe("OtpInput", () => {
  it("chỉ nhận chữ số, tối đa 6, và gắn được nhãn", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByLabelText("Mã OTP");
    await user.type(input, "1a2b34567");
    expect(input).toHaveValue("123456");
    expect(input).toHaveAttribute("autocomplete", "one-time-code");
  });

  it("dán cả mã vào một lần và xóa lùi từng số", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByLabelText("Mã OTP");
    await user.click(input);
    await user.paste("482 913");
    expect(input).toHaveValue("482913");
    await user.keyboard("{Backspace}");
    expect(input).toHaveValue("48291");
  });

  it("bôi đen cả mã rồi dán hoặc gõ thì mã mới thay mã cũ", async () => {
    const user = userEvent.setup();
    render(<Harness initial="111111" />);
    const input = screen.getByLabelText("Mã OTP");
    await user.tripleClick(input);
    await user.paste("246810");
    expect(input).toHaveValue("246810");
    await user.click(input);
    await user.keyboard("{Control>}a{/Control}9");
    expect(input).toHaveValue("9");
  });

  it("chọn một phần mã thì con trỏ về cuối, gõ tiếp không chèn giữa", async () => {
    const user = userEvent.setup();
    render(<Harness initial="123" />);
    const input = screen.getByLabelText("Mã OTP") as HTMLInputElement;
    await user.pointer({
      target: input,
      offset: 1,
      keys: "[MouseLeft]",
    });
    input.setSelectionRange(1, 2);
    input.dispatchEvent(new Event("select", { bubbles: true }));
    await user.keyboard("4");
    expect(input).toHaveValue("1234");
  });

  it("báo lỗi qua aria-invalid", () => {
    render(<OtpInput id="x" invalid onChange={() => {}} value="" />);
    expect(screen.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
  });
});
