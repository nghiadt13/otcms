import { describe, expect, it } from "vitest";
import { formatOrderCode } from "./orderCode";

describe("formatOrderCode", () => {
  it("rút gọn mã SO dài từ DB thành dạng chữ hoa 8 ký tự sau dấu gạch ngang", () => {
    expect(formatOrderCode("SO-ee4bca1455204fb09bd20446f1e06")).toBe(
      "SO-EE4BCA14",
    );
  });

  it("giữ nguyên mã ngắn hoặc mã không theo mẫu tiền tố-hex", () => {
    expect(formatOrderCode("CLS-1")).toBe("CLS-1");
    expect(formatOrderCode("CD1")).toBe("CD1");
  });
});
