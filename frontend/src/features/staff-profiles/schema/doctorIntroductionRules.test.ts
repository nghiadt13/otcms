import { describe, expect, it } from "vitest";
import {
  trimDoctorIntroduction,
  validateDoctorIntroduction,
} from "./doctorIntroductionRules";

const valid = {
  specialties: "Cột sống, Khớp gối",
  qualifications: "Tiến sĩ",
  biography: "Giới thiệu ngắn.",
};

describe("validateDoctorIntroduction", () => {
  it("hợp lệ và cho phép để trống", () => {
    expect(validateDoctorIntroduction(valid)).toEqual({});
    expect(
      validateDoctorIntroduction({
        specialties: "",
        qualifications: "",
        biography: "",
      }),
    ).toEqual({});
  });

  it("chặn chuỗi quá dài và chuyên khoa có ký hiệu lạ", () => {
    expect(
      Object.keys(
        validateDoctorIntroduction({
          specialties: "Nội, Nội, ???",
          qualifications: "q".repeat(201),
          biography: "b".repeat(50_000),
        }),
      ).sort(),
    ).toEqual(["biography", "qualifications", "specialties"]);
  });

  it("chuỗi chỉ có khoảng trắng được xem là rỗng và bỏ khoảng trắng hai đầu khi gửi", () => {
    const value = {
      specialties: "  ",
      qualifications: " Th.S ",
      biography: "   ",
    };
    expect(validateDoctorIntroduction(value)).toEqual({});
    expect(trimDoctorIntroduction(value)).toEqual({
      specialties: "",
      qualifications: "Th.S",
      biography: "",
    });
  });
});
