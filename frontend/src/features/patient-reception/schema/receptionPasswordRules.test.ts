import { describe, expect, it } from "vitest";
import { passwordChangeError } from "./receptionPasswordRules";

describe("passwordChangeError", () => {
  it("mật khẩu mới hợp lệ và khớp thì không lỗi", () => {
    expect(
      passwordChangeError("Cu12345678", "Moi12345678", "Moi12345678"),
    ).toBeNull();
  });

  it("theo chính sách: 8–64 ký tự, có chữ và số", () => {
    expect(passwordChangeError("Cu12345678", "1", "1")).toMatch(/ít nhất 8/);
    expect(passwordChangeError("Cu12345678", "abcdefgh", "abcdefgh")).toMatch(
      /chữ cái và chữ số/,
    );
    expect(passwordChangeError("Cu12345678", "12345678", "12345678")).toMatch(
      /chữ cái và chữ số/,
    );
    const long = `a1${"b".repeat(99)}`;
    expect(passwordChangeError("Cu12345678", long, long)).toBe(
      "Mật khẩu mới tối đa 64 ký tự.",
    );
  });

  it("mật khẩu mới phải khác hiện tại và nhập lại phải khớp", () => {
    expect(passwordChangeError("Cu12345678", "Cu12345678", "Cu12345678")).toBe(
      "Mật khẩu mới phải khác mật khẩu hiện tại.",
    );
    expect(
      passwordChangeError("Cu12345678", "Moi12345678", "Moi1234567"),
    ).toMatch(/chưa khớp/);
    expect(passwordChangeError("Cu12345678", "Moi12345678", "")).toMatch(
      /chưa khớp/,
    );
  });

  it("thiếu mật khẩu hiện tại", () => {
    expect(passwordChangeError("", "Moi12345678", "Moi12345678")).toBe(
      "Nhập mật khẩu hiện tại.",
    );
  });
});
