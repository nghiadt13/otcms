import { describe, expect, it } from "vitest";
import {
  buildVietQrPayload,
  crc16Ccitt,
  parseVietQrPayload,
  sanitizeTransferPurpose,
} from "./vietQrPayload";

describe("vietQrPayload", () => {
  it("CRC-16/CCITT-FALSE khớp vector chuẩn", () => {
    expect(crc16Ccitt("123456789")).toBe("29B1");
  });

  it("tạo payload có số tiền và nội dung, CRC khớp tính độc lập", () => {
    // Giá trị kỳ vọng tính bằng binascii.crc_hqx(…, 0xFFFF) của Python, không dùng code này.
    expect(
      buildVietQrPayload({
        bankBin: "970436",
        accountNumber: "0123456789012",
        amount: 150000,
        purpose: "HOAN TIEN INV-0001",
      }),
    ).toBe(
      "00020101021238570010A00000072701270006970436011301234567890120208QRIBFTTA530370454061500005802VN62210817HOAN TIEN INV0001630492C9",
    );
  });

  it("không có số tiền thì là QR tĩnh và bỏ trường 54", () => {
    const payload = buildVietQrPayload({
      bankBin: "970436",
      accountNumber: "0123456789",
    });
    expect(payload.startsWith("000201010211")).toBe(true);
    expect(payload).not.toContain("5406");
    expect(payload.slice(-4)).toBe(crc16Ccitt(payload.slice(0, -4)));
  });

  it("nội dung bỏ dấu và ký tự đặc biệt", () => {
    expect(sanitizeTransferPurpose("Hoàn tiền  #HĐ-01")).toBe("HOAN TIEN HD01");
  });

  it("từ chối BIN hoặc số tài khoản sai", () => {
    expect(() =>
      buildVietQrPayload({ bankBin: "97043", accountNumber: "123" }),
    ).toThrow();
    expect(() =>
      buildVietQrPayload({ bankBin: "970436", accountNumber: "12-3" }),
    ).toThrow();
  });

  it("giải mã VietQR hợp lệ lấy BIN và số tài khoản, bỏ qua tên NA", () => {
    const payload = buildVietQrPayload({
      bankBin: "970436",
      accountNumber: "0123456789012",
    });
    expect(parseVietQrPayload(payload)).toEqual({
      bankBin: "970436",
      accountNumber: "0123456789012",
    });
  });

  it("giải mã VietQR có tag 59 (tên chủ tài khoản) và từ chối CRC sai", () => {
    const body =
      "00020101021138530010A0000007270123000697043601090123456780208QRIBFTTA53037045802VN5912NGUYEN VAN A6304";
    const valid = body + crc16Ccitt(body);
    expect(parseVietQrPayload(valid)).toEqual({
      bankBin: "970436",
      accountNumber: "012345678",
      accountName: "NGUYEN VAN A",
    });
    expect(parseVietQrPayload(valid.slice(0, -1) + "0")).toBeNull();
    expect(parseVietQrPayload("not-a-vietqr")).toBeNull();
  });
});
