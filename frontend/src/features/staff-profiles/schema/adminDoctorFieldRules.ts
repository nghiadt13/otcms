import { isValidPersonName } from "@/lib/domain/personNameFormat";
import type { DoctorProfileInput } from "../api/adminDoctorApi";
import {
  BIOGRAPHY_MAX,
  CONSULTATION_MAX,
  CONTACT_MAX,
  QUALIFICATIONS_MAX,
  SPECIALTIES_MAX,
  isValidWorkContact,
} from "./staffProfileFieldRules";

// Quy tắc cho màn Admin "Hồ sơ bác sĩ" (ghi qua /api/v1/admin/doctor-profiles). Cùng giới hạn với form
// nhân viên (staffProfileFieldRules) và BE DoctorProfileInputRules.

export type AdminDoctorFieldErrors = Partial<
  Record<keyof DoctorProfileInput, string>
>;

export const PHOTO_URL_MAX = 2048;
const SPECIALTY_ITEM_MAX = 100;
// Một chuyên khoa: bắt đầu bằng chữ/số, sau đó chữ, số, khoảng trắng và . ' ( ) / + -
const SPECIALTY_ITEM = /^[\p{L}\p{N}][\p{L}\p{N}\p{M} .'’()/+-]*$/u;

/** Đường dẫn ảnh: http/https tuyệt đối, tên miền có dấu chấm, không khoảng trắng. */
export function isValidPhotoUrl(value: string): boolean {
  const text = value.trim();
  if (text.length > PHOTO_URL_MAX || /\s/.test(text)) return false;
  try {
    const url = new URL(text);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.hostname.includes(".") &&
      !url.hostname.startsWith(".") &&
      !url.hostname.endsWith(".")
    );
  } catch {
    return false;
  }
}

/** Chuyên khoa nhập tay: các nhãn ngắn cách nhau bằng dấu phẩy (bỏ qua mục rỗng). */
export function isValidSpecialtiesText(value: string): boolean {
  const text = value.trim();
  if (text.length > SPECIALTIES_MAX) return false;
  return text
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .every(
      (item) => item.length <= SPECIALTY_ITEM_MAX && SPECIALTY_ITEM.test(item),
    );
}

/**
 * Kiểm bản nháp hồ sơ bác sĩ trước khi gửi. `stored` là giá trị đang lưu: ô giữ nguyên thì không bắt sửa
 * (ví dụ ảnh đã tải lên có đường dẫn nội bộ, liên hệ cũ của dữ liệu mẫu).
 */
export function validateAdminDoctorDraft(
  draft: DoctorProfileInput,
  stored?: { photoUrl: string | null; workContact: string | null },
): AdminDoctorFieldErrors {
  const errors: AdminDoctorFieldErrors = {};
  const text = (key: keyof DoctorProfileInput) => (draft[key] ?? "").trim();

  if (!isValidPersonName(text("fullName").replace(/\s+/g, " ")))
    errors.fullName =
      "Nhập họ tên gồm chữ cái, 2–100 ký tự (không có số hoặc ký hiệu lạ).";

  const contact = text("workContact");
  if (
    contact &&
    contact !== (stored?.workContact ?? "").trim() &&
    !isValidWorkContact(contact)
  )
    errors.workContact = `Nhập số di động 10 số (có thể bắt đầu bằng +84) hoặc email hợp lệ, tối đa ${CONTACT_MAX} ký tự.`;

  const photo = text("photoUrl");
  if (
    photo &&
    photo !== (stored?.photoUrl ?? "").trim() &&
    !isValidPhotoUrl(photo)
  )
    errors.photoUrl =
      "Đường dẫn ảnh phải là địa chỉ http:// hoặc https:// hợp lệ, không có khoảng trắng.";

  if (!isValidSpecialtiesText(text("specialties")))
    errors.specialties = `Chuyên khoa gồm các tên ngắn cách nhau bằng dấu phẩy, không có ký hiệu lạ, tối đa ${SPECIALTIES_MAX} ký tự.`;
  if (text("qualifications").length > QUALIFICATIONS_MAX)
    errors.qualifications = `Trình độ tối đa ${QUALIFICATIONS_MAX} ký tự.`;
  if (text("biography").length > BIOGRAPHY_MAX)
    errors.biography = `Tiểu sử tối đa ${BIOGRAPHY_MAX} ký tự.`;
  if (text("consultationInformation").length > CONSULTATION_MAX)
    errors.consultationInformation = `Thông tin khám tối đa ${CONSULTATION_MAX} ký tự.`;
  return errors;
}
