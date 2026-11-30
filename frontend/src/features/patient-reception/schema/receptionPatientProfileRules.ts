import { isValidBirthDate } from "@/lib/domain/dateRules";
import { isValidEmail, MAX_EMAIL_LENGTH } from "@/lib/domain/emailFormat";
import { isValidIdentityDocumentNumber } from "@/lib/domain/identityDocumentFormat";
import { isValidPersonName } from "@/lib/domain/personNameFormat";
import {
  isValidVietnamMobile,
  toDomesticPhone,
} from "@/lib/domain/phoneFormat";
import { todayIsoDate } from "@/lib/format/formatDate";
import type { ReceptionPatientInput } from "../api/receptionLiveApi";

// Luật form tạo/sửa hồ sơ bệnh nhân tại quầy. Mọi luật dùng helper chung ở lib/domain nên khớp BE.

export const MAX_PERSON_NAME_INPUT = 100;
export const MAX_ADDRESS_LENGTH = 255;
/** Số giấy tờ tối đa 20 ký tự (hộ chiếu, mã định danh). */
export const MAX_DOCUMENT_NUMBER_LENGTH = 20;
export { MAX_EMAIL_LENGTH };

export const fieldMessages = {
  fullName:
    "Nhập họ và tên từ 2 đến 100 ký tự, chỉ gồm chữ cái (không số, không ký hiệu lạ).",
  dateOfBirth:
    "Nhập ngày sinh hợp lệ, không ở tương lai và không quá 120 tuổi.",
  phone:
    "Nhập số di động Việt Nam gồm 10 số, ví dụ 0912 345 678 hoặc +84 912 345 678.",
  phoneOwnerType: "Chọn chủ số điện thoại.",
  gender: "Chọn giới tính.",
  address: `Nhập địa chỉ liên hệ, tối đa ${MAX_ADDRESS_LENGTH} ký tự.`,
  identityDocumentType: "Chọn loại giấy tờ tương ứng với số đã nhập.",
  nationalId:
    "CCCD gồm đúng 12 chữ số; định danh hoặc hộ chiếu gồm 6–20 chữ và số, không có khoảng trắng hay ký hiệu.",
  email: "Nhập địa chỉ email hợp lệ, ví dụ ten@example.com.",
  emailOwnerType: "Chọn chủ email của địa chỉ đã nhập.",
};

const DOCUMENT_NUMBER_MISSING = "Nhập số giấy tờ đã chọn loại.";

export type ProfileFieldErrors = Partial<typeof fieldMessages>;

/** Họ tên: bỏ khoảng trắng hai đầu, gộp khoảng trắng liền nhau, chuẩn hóa NFC (như BE normalizeName). */
export function normalizePersonName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").normalize("NFC");
}

/** Trả lỗi theo trường; rỗng nghĩa là hợp lệ. `today` tách ra để kiểm thử. */
export function validateReceptionPatient(
  input: ReceptionPatientInput,
  emailLocked: boolean,
  today: string = todayIsoDate(),
): ProfileFieldErrors {
  const errors: ProfileFieldErrors = {};
  const email = input.email?.trim();
  const documentNumber = input.nationalId?.trim();

  if (!isValidPersonName(normalizePersonName(input.fullName)))
    errors.fullName = fieldMessages.fullName;
  if (!isValidBirthDate(input.dateOfBirth, today))
    errors.dateOfBirth = fieldMessages.dateOfBirth;
  if (!isValidVietnamMobile(input.phone)) errors.phone = fieldMessages.phone;
  const address = input.address.trim();
  if (!address || address.length > MAX_ADDRESS_LENGTH)
    errors.address = fieldMessages.address;
  if (
    documentNumber &&
    input.identityDocumentType &&
    !isValidIdentityDocumentNumber(input.identityDocumentType, documentNumber)
  )
    errors.nationalId = fieldMessages.nationalId;
  if (documentNumber && !input.identityDocumentType)
    errors.identityDocumentType = fieldMessages.identityDocumentType;
  // Đã chọn loại giấy tờ thì phải nhập số, không lưu loại mà thiếu số.
  if (!documentNumber && input.identityDocumentType)
    errors.nationalId = DOCUMENT_NUMBER_MISSING;
  if (!emailLocked && email && !isValidEmail(email))
    errors.email = fieldMessages.email;
  if (!emailLocked && email && !input.emailOwnerType)
    errors.emailOwnerType = fieldMessages.emailOwnerType;
  if (!emailLocked && !email && input.emailOwnerType)
    errors.email = "Nhập email hoặc bỏ chọn chủ email.";
  return errors;
}

/** Thân gửi BE sau khi đã kiểm tra: tên gộp khoảng trắng, SĐT dạng nội địa, chuỗi đã trim. */
export function normalizeReceptionPatient(
  input: ReceptionPatientInput,
): ReceptionPatientInput {
  const email = input.email?.trim() || null;
  return {
    ...input,
    fullName: normalizePersonName(input.fullName),
    phone: toDomesticPhone(input.phone) ?? input.phone.trim(),
    address: input.address.trim(),
    nationalId: input.nationalId?.trim() || null,
    email,
    emailOwnerType: email ? input.emailOwnerType : null,
  };
}
