import { describe, expect, it } from "vitest";
import type { DoctorProfileInput } from "../api/adminDoctorApi";
import {
  isValidPhotoUrl,
  isValidSpecialtiesText,
  validateAdminDoctorDraft,
} from "./adminDoctorFieldRules";

const valid: DoctorProfileInput = {
  fullName: "BS. Nguyễn Minh Quân",
  photoUrl: "https://cdn.example.com/a.jpg",
  workContact: "0901234567",
  specialties: "Chấn thương chỉnh hình, khám tổng quát",
  qualifications: "Thạc sĩ - Bác sĩ Nội trú",
  biography: "Hơn 12 năm điều trị.",
  consultationInformation: "",
};

describe("validateAdminDoctorDraft", () => {
  it("bản nháp hợp lệ và các ô tuỳ chọn để trống thì không có lỗi", () => {
    expect(validateAdminDoctorDraft(valid)).toEqual({});
    expect(
      validateAdminDoctorDraft({
        ...valid,
        photoUrl: "",
        workContact: "",
        specialties: "",
      }),
    ).toEqual({});
  });

  it.each(["1", "123", "@@", "Dr 01"])("từ chối họ tên %s", (fullName) => {
    expect(
      Object.keys(validateAdminDoctorDraft({ ...valid, fullName })),
    ).toEqual(["fullName"]);
  });

  it.each(["abc", "....", "xyz", "12345678"])(
    "từ chối liên hệ công việc %s",
    (workContact) => {
      expect(
        Object.keys(validateAdminDoctorDraft({ ...valid, workContact })),
      ).toEqual(["workContact"]);
    },
  );

  it("liên hệ và ảnh giữ nguyên so với bản đang lưu thì không bắt sửa", () => {
    const draft = {
      ...valid,
      workContact: "bs.quan@localhost",
      photoUrl: "/api/v1/staff-profiles/abc/photo",
    };
    expect(Object.keys(validateAdminDoctorDraft(draft)).sort()).toEqual([
      "photoUrl",
      "workContact",
    ]);
    expect(
      validateAdminDoctorDraft(draft, {
        workContact: "bs.quan@localhost",
        photoUrl: "/api/v1/staff-profiles/abc/photo",
      }),
    ).toEqual({});
  });

  it("giới hạn độ dài trình độ, tiểu sử, thông tin khám, chuyên khoa", () => {
    expect(
      Object.keys(
        validateAdminDoctorDraft({
          ...valid,
          qualifications: "a".repeat(201),
          biography: "b".repeat(2001),
          consultationInformation: "c".repeat(1001),
          specialties: "d".repeat(501),
        }),
      ).sort(),
    ).toEqual([
      "biography",
      "consultationInformation",
      "qualifications",
      "specialties",
    ]);
  });
});

describe("isValidPhotoUrl", () => {
  it.each(["https://cdn.example.com/a.jpg", " http://a.vn/x.png "])(
    "nhận %s",
    (value) => expect(isValidPhotoUrl(value)).toBe(true),
  );
  it.each([
    "https://",
    "http://a b",
    "https://.",
    "ftp://a.com/x",
    "javascript:alert(1)",
    "https://localhost/a.jpg",
    "/api/v1/x",
  ])("từ chối %s", (value) => expect(isValidPhotoUrl(value)).toBe(false));
});

describe("isValidSpecialtiesText", () => {
  it("nhận danh sách tên ngắn, bỏ qua mục rỗng", () => {
    expect(isValidSpecialtiesText("Cột sống, Khớp gối,")).toBe(true);
    expect(isValidSpecialtiesText("")).toBe(true);
  });
  it("từ chối ký hiệu lạ hoặc mục quá dài", () => {
    expect(isValidSpecialtiesText("Nội, Nội, ???")).toBe(false);
    expect(isValidSpecialtiesText("a".repeat(101))).toBe(false);
  });
});
