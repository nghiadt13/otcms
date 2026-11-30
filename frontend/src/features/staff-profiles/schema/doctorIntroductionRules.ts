import { isValidSpecialtiesText } from "./adminDoctorFieldRules";
import {
  BIOGRAPHY_MAX,
  QUALIFICATIONS_MAX,
  SPECIALTIES_MAX,
} from "./staffProfileFieldRules";

export type DoctorIntroduction = {
  specialties: string;
  qualifications: string;
  biography: string;
};

export type DoctorIntroductionErrors = Partial<
  Record<keyof DoctorIntroduction, string>
>;

/** Giới hạn từng ô của form giới thiệu công khai (khớp BE DoctorIntroduction). */
export const INTRODUCTION_MAX: Record<keyof DoctorIntroduction, number> = {
  specialties: SPECIALTIES_MAX,
  qualifications: QUALIFICATIONS_MAX,
  biography: BIOGRAPHY_MAX,
};

/** Kiểm trước khi gửi; mọi ô không bắt buộc nhưng có giới hạn độ dài, chuyên khoa là danh sách tên ngắn. */
export function validateDoctorIntroduction(
  value: DoctorIntroduction,
): DoctorIntroductionErrors {
  const errors: DoctorIntroductionErrors = {};
  if (!isValidSpecialtiesText(value.specialties))
    errors.specialties = `Chuyên khoa gồm các tên ngắn cách nhau bằng dấu phẩy, không có ký hiệu lạ, tối đa ${SPECIALTIES_MAX} ký tự.`;
  if (value.qualifications.trim().length > QUALIFICATIONS_MAX)
    errors.qualifications = `Bằng cấp, trình độ tối đa ${QUALIFICATIONS_MAX} ký tự.`;
  if (value.biography.trim().length > BIOGRAPHY_MAX)
    errors.biography = `Tiểu sử, giới thiệu tối đa ${BIOGRAPHY_MAX} ký tự.`;
  return errors;
}

/** Bản gửi đi: bỏ khoảng trắng hai đầu từng ô. */
export function trimDoctorIntroduction(
  value: DoctorIntroduction,
): DoctorIntroduction {
  return {
    specialties: value.specialties.trim(),
    qualifications: value.qualifications.trim(),
    biography: value.biography.trim(),
  };
}
