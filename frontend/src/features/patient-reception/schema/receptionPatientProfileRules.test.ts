import { describe, expect, it } from "vitest";
import type { ReceptionPatientInput } from "../api/receptionLiveApi";
import {
  fieldMessages,
  normalizeReceptionPatient,
  validateReceptionPatient,
} from "./receptionPatientProfileRules";

const TODAY = "2026-11-30";
const VALID: ReceptionPatientInput = {
  fullName: "Nguyễn An",
  phone: "0912 345 678",
  phoneOwnerType: "PATIENT",
  dateOfBirth: "1990-01-01",
  gender: "MALE",
  address: "Hà Nội",
  nationalId: null,
  identityDocumentType: null,
  email: null,
  emailOwnerType: null,
};
const check = (patch: Partial<ReceptionPatientInput>) =>
  validateReceptionPatient({ ...VALID, ...patch }, false, TODAY);

describe("validateReceptionPatient", () => {
  it("bộ giá trị đầy đủ hợp lệ", () => {
    expect(check({})).toEqual({});
  });

  it.each(["12345678", "1234567890", "0123456", "0000000000", "+14155550123"])(
    "SĐT %s không phải di động Việt Nam thì bị từ chối",
    (phone) => {
      expect(check({ phone }).phone).toBe(fieldMessages.phone);
    },
  );

  it.each(["+84 912-345-678", "0912345678", "84912345678", "0084 912 345 678"])(
    "SĐT %s hợp lệ",
    (phone) => {
      expect(check({ phone }).phone).toBeUndefined();
    },
  );

  it("ngày sinh: có cận dưới 120 tuổi, không tương lai, không ngày giả", () => {
    expect(check({ dateOfBirth: "0001-01-01" }).dateOfBirth).toBeDefined();
    expect(check({ dateOfBirth: "1800-05-20" }).dateOfBirth).toBeDefined();
    expect(check({ dateOfBirth: "1906-11-29" }).dateOfBirth).toBeDefined();
    expect(check({ dateOfBirth: "1906-11-30" }).dateOfBirth).toBeUndefined();
    expect(check({ dateOfBirth: "2026-12-01" }).dateOfBirth).toBeDefined();
    expect(check({ dateOfBirth: "2026-02-31" }).dateOfBirth).toBeDefined();
    expect(check({ dateOfBirth: "" }).dateOfBirth).toBeDefined();
  });

  it("chọn loại giấy tờ mà bỏ trống số thì báo lỗi ở ô số", () => {
    expect(
      check({ identityDocumentType: "CCCD", nationalId: null }).nationalId,
    ).toBe("Nhập số giấy tờ đã chọn loại.");
    expect(
      check({ identityDocumentType: "PASSPORT", nationalId: "  " }).nationalId,
    ).toBe("Nhập số giấy tờ đã chọn loại.");
  });

  it("số giấy tờ kiểm theo loại; có số mà thiếu loại báo ở ô loại", () => {
    expect(
      check({ identityDocumentType: "CCCD", nationalId: "C1234567" })
        .nationalId,
    ).toBe(fieldMessages.nationalId);
    expect(
      check({ identityDocumentType: "PASSPORT", nationalId: "C1234567" })
        .nationalId,
    ).toBeUndefined();
    expect(check({ nationalId: "079098001234" }).identityDocumentType).toBe(
      fieldMessages.identityDocumentType,
    );
  });

  it("địa chỉ bắt buộc và tối đa 255 ký tự", () => {
    expect(check({ address: "  " }).address).toBe(fieldMessages.address);
    expect(check({ address: "a".repeat(256) }).address).toBe(
      fieldMessages.address,
    );
    expect(check({ address: "a".repeat(255) }).address).toBeUndefined();
  });

  it("họ tên có số hoặc quá dài bị từ chối, nhiều khoảng trắng được gộp", () => {
    expect(check({ fullName: "Nguyễn An 2" }).fullName).toBeDefined();
    expect(check({ fullName: "A".repeat(101) }).fullName).toBeDefined();
    expect(check({ fullName: "Nguyễn    An" }).fullName).toBeUndefined();
  });

  it("email sai dạng bị từ chối; email khóa thì bỏ qua", () => {
    expect(check({ email: "a@b", emailOwnerType: "PATIENT" }).email).toBe(
      fieldMessages.email,
    );
    expect(
      validateReceptionPatient({ ...VALID, email: "a@b" }, true, TODAY).email,
    ).toBeUndefined();
  });
});

describe("normalizeReceptionPatient", () => {
  it("gửi tên gộp khoảng trắng, SĐT nội địa, chuỗi đã trim", () => {
    expect(
      normalizeReceptionPatient({
        ...VALID,
        fullName: "  Nguyễn   An ",
        phone: "+84 912-345-678",
        address: "  Hà Nội ",
        nationalId: " C1234567 ",
        identityDocumentType: "PASSPORT",
        email: "  an@example.com ",
        emailOwnerType: "PATIENT",
      }),
    ).toMatchObject({
      fullName: "Nguyễn An",
      phone: "0912345678",
      address: "Hà Nội",
      nationalId: "C1234567",
      email: "an@example.com",
    });
  });

  it("bỏ chủ email khi email trống", () => {
    expect(
      normalizeReceptionPatient({
        ...VALID,
        email: "  ",
        emailOwnerType: "PATIENT",
      }),
    ).toMatchObject({ email: null, emailOwnerType: null });
  });
});
