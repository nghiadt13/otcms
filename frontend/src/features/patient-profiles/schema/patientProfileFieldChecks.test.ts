import { describe, expect, it } from "vitest";
import {
  checkCitizenId,
  checkFullName,
  checkPhone,
  checkRequiredCitizenId,
  documentNumberFromInput,
  documentNumberMaxLength,
  localPhoneFromInput,
  normalizeFullName,
} from "./patientProfileFieldChecks";

describe("localPhoneFromInput (ô SĐT có sẵn +84)", () => {
  it.each([
    ["912345678", "0912345678"],
    ["0912 345 678", "0912345678"],
    ["+84 912-345-678", "0912345678"],
    ["+84 (0) 912-345-678", "0912345678"],
    ["0084912345678", "0912345678"],
    ["84912345678", "0912345678"],
  ])("dán %s ra %s", (raw, expected) => {
    expect(localPhoneFromInput(raw)).toBe(expected);
  });

  it("số 084... gõ dở không bị cắt nhầm mã vùng", () => {
    expect(localPhoneFromInput("841234567")).toBe("0841234567");
    // Gõ thêm số thứ 10: vẫn giữ 9 số đầu, không nhảy sang số khác.
    expect(localPhoneFromInput("8412345678")).toBe("0841234567");
  });

  it("chưa gõ gì hoặc chỉ gõ 0 thì rỗng; mã nước khác xóa trắng thay vì lưu sai số", () => {
    expect(localPhoneFromInput("")).toBe("");
    expect(localPhoneFromInput("0")).toBe("");
    expect(localPhoneFromInput("+84")).toBe("");
    expect(localPhoneFromInput("+33 612345678")).toBe("");
  });
});

describe("checkPhone", () => {
  it("chỉ nhận di động Việt Nam 10 số đầu 03/05/07/08/09", () => {
    expect(checkPhone("0912 345 678")).toBeUndefined();
    expect(checkPhone("0332345678")).toBeUndefined();
    for (const bad of [
      "0000000000",
      "0123456789",
      "0100000000",
      "12345",
      "0212345678",
    ])
      expect(checkPhone(bad)).toMatch(/số di động Việt Nam/);
    expect(checkPhone("")).toBe("Nhập số điện thoại.");
  });
});

describe("số giấy tờ theo loại", () => {
  it("CCCD đúng 12 số; hộ chiếu và mã định danh 6–20 chữ hoặc số", () => {
    expect(checkCitizenId("079098001234", "CCCD")).toBeUndefined();
    expect(checkCitizenId("C1234567", "CCCD")).toBe("CCCD gồm đúng 12 chữ số.");
    expect(checkCitizenId("C1234567", "PASSPORT")).toBeUndefined();
    expect(checkCitizenId("C12", "PASSPORT")).toBe(
      "Số hộ chiếu gồm 6–20 chữ hoặc số, không có khoảng trắng.",
    );
    expect(checkCitizenId("A".repeat(21), "PERSONAL_ID")).toBe(
      "Mã định danh gồm 6–20 chữ hoặc số, không có khoảng trắng.",
    );
    expect(checkCitizenId("", "PASSPORT")).toBeUndefined();
  });

  it("hồ sơ Bản thân bắt buộc có số, kể cả loại không phải CCCD", () => {
    expect(checkRequiredCitizenId("", "CCCD")).toBe("Nhập số CCCD.");
    expect(checkRequiredCitizenId("", "PASSPORT")).toBe("Nhập số giấy tờ.");
    expect(checkRequiredCitizenId("C1234567", "PASSPORT")).toBeUndefined();
  });

  it("ô nhập lọc ký tự theo loại: CCCD chỉ số tối đa 12, loại khác chữ+số tối đa 20", () => {
    expect(documentNumberFromInput("0790 98a001234999", "CCCD")).toBe(
      "079098001234",
    );
    expect(documentNumberFromInput("C 12-34 567", "PASSPORT")).toBe("C1234567");
    expect(documentNumberFromInput("A".repeat(30), "PERSONAL_ID")).toHaveLength(
      20,
    );
    expect(documentNumberMaxLength("CCCD")).toBe(12);
    expect(documentNumberMaxLength("PASSPORT")).toBe(20);
  });
});

describe("họ tên", () => {
  it("gộp khoảng trắng liền nhau trước khi kiểm và khi gửi", () => {
    expect(normalizeFullName("  Nguyễn    Văn   A ")).toBe("Nguyễn Văn A");
    expect(checkFullName("Nguyễn    Văn   A")).toBeUndefined();
    expect(checkFullName("A".repeat(101))).toBe("Họ và tên tối đa 100 ký tự.");
  });
});
