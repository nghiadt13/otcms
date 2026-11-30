import type { MsgCode } from "@/lib/api/apiError";
import { isValidEmail } from "@/lib/domain/emailFormat";
import type { StaffRole } from "@/lib/domain/clinicRoles";
import { isValidPersonName } from "@/lib/domain/personNameFormat";
import { isValidVietnamMobile } from "@/lib/domain/phoneFormat";
import type { DoctorInfo } from "../types/staffProfile";

export type StaffProfileFieldKey =
  | "displayName"
  | "workContact"
  | "photo"
  | "doctor.qualifications"
  | "doctor.biography"
  | "doctor.consultationInfo";

export type StaffProfileFieldErrors = Partial<
  Record<StaffProfileFieldKey, MsgCode>
>;

export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const PHOTO_ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Giới hạn dùng chung cho form nhân viên, màn Admin bác sĩ và form giới thiệu của bác sĩ
// (khớp BE StaffProfileAdminService và DoctorProfileInputRules).
export const NAME_MAX = 100;
export const CONTACT_MAX = 100;
export const QUALIFICATIONS_MAX = 200;
export const BIOGRAPHY_MAX = 2000;
export const CONSULTATION_MAX = 1000;
export const SPECIALTIES_MAX = 500;

/**
 * Liên hệ công việc: số di động VN (10 số, nhận cả +84) hoặc email (R3 chưa chốt, mặc định đã chọn).
 * Chuỗi toàn ký hiệu như "--------" bị từ chối vì không có chữ số.
 */
export function isValidWorkContact(value: string): boolean {
  const text = value.trim();
  return (
    text.length > 0 &&
    text.length <= CONTACT_MAX &&
    (isValidVietnamMobile(text) || isValidEmail(text))
  );
}

type Values = {
  displayName: string;
  workContact: string;
  doctor?: Pick<
    DoctorInfo,
    "qualifications" | "biography" | "consultationInfo"
  >;
};

/**
 * Trả bản đồ ô → MSG-12; rỗng nghĩa là hợp lệ. Nhóm bác sĩ chỉ xét khi vai trò là bác sĩ.
 * `unchangedContact`: liên hệ đang lưu trên hồ sơ cũ; giữ nguyên thì không bắt sửa lại định dạng.
 */
export function validateStaffProfileInput(
  values: Values,
  role: StaffRole,
  unchangedContact = "",
): StaffProfileFieldErrors {
  const errors: StaffProfileFieldErrors = {};
  const name = values.displayName.trim().replace(/\s+/g, " ");
  if (!isValidPersonName(name)) errors.displayName = "MSG-12";
  const contact = values.workContact.trim();
  const keepsStoredContact =
    contact.length > 0 && contact === unchangedContact.trim();
  if (!keepsStoredContact && !isValidWorkContact(contact))
    errors.workContact = "MSG-12";
  if (role === "ORTHOPEDIC_DOCTOR" && values.doctor) {
    if (values.doctor.qualifications.length > QUALIFICATIONS_MAX)
      errors["doctor.qualifications"] = "MSG-12";
    if (values.doctor.biography.length > BIOGRAPHY_MAX)
      errors["doctor.biography"] = "MSG-12";
    if (values.doctor.consultationInfo.length > CONSULTATION_MAX)
      errors["doctor.consultationInfo"] = "MSG-12";
  }
  return errors;
}

/** Kiểm sơ bộ ảnh; BE kiểm lại theo nội dung file. */
export function validatePhotoFile(file: File): MsgCode | null {
  if (!PHOTO_ACCEPTED_TYPES.includes(file.type)) return "MSG-12";
  if (file.size > PHOTO_MAX_BYTES) return "MSG-12";
  return null;
}
