import { isValidEmail, MAX_EMAIL_LENGTH } from "@/lib/domain/emailFormat";
import { isValidIdentityDocumentNumber } from "@/lib/domain/identityDocumentFormat";
import { isValidPersonName } from "@/lib/domain/personNameFormat";
import { isValidVietnamMobile } from "@/lib/domain/phoneFormat";
import {
  CARE_RELATIONSHIP_LABELS,
  type CareRelationship,
} from "@/lib/domain/careRelationship";
import type { IdentityDocumentType } from "../types/patientProfile";

// Từng luật của một trường hồ sơ. Mỗi hàm nhận chuỗi người dùng gõ (đã có thể có khoảng trắng)
// và trả câu lỗi dưới ô, hoặc undefined khi hợp lệ. Trường tùy chọn rỗng thì hợp lệ.

export const MAX_NAME_LENGTH = 100;
export const MAX_ADDRESS_LENGTH = 255;
export { MAX_EMAIL_LENGTH };

/** Bỏ khoảng trắng, dấu chấm, gạch: "0912 345.678" → "0912345678". */
export function normalizePhone(raw: string): string {
  return raw.replace(/[\s.-]/g, "");
}

/** Số điện thoại hiện sau "+84": 9 chữ số, đủ 11 chữ số cùng mã vùng. */
export const PHONE_DIGITS_AFTER_COUNTRY_CODE = 9;
export const CITIZEN_ID_LENGTH = 12;
/** Hộ chiếu và mã định danh cá nhân: 6–20 chữ hoặc số. */
export const OTHER_DOCUMENT_MAX_LENGTH = 20;
/** Ô SĐT nhận cả chuỗi dán có định dạng ("+84 (0) 912-345-678"), nên cho dài hơn 9 số. */
export const PHONE_INPUT_MAX_LENGTH = 32;

/** Chỉ giữ chữ số, cắt ở độ dài tối đa: dùng cho ô gõ số (CCCD). */
export function digitsOnly(raw: string, maxLength: number): string {
  return raw.replace(/\D/g, "").slice(0, maxLength);
}

/** Họ tên gửi đi: bỏ khoảng trắng hai đầu, gộp khoảng trắng liền nhau, chuẩn hóa NFC (như BE). */
export function normalizeFullName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").normalize("NFC");
}

/**
 * Chuỗi người dùng gõ hoặc dán vào ô có sẵn "+84" → số nội địa dạng "0xxxxxxxxx" (dạng BE lưu).
 * Chấp nhận dán "+84 912...", "+84 (0) 912-345-678", "84912...", "0912...": mã vùng chỉ bị bỏ khi
 * ghi rõ "+84"/"0084" hoặc dán đủ 11 số "84xxxxxxxxx" (số 084... gõ dở không bị cắt nhầm). Mã nước
 * khác ("+33...") xóa trắng ô thay vì lưu sai số. Chưa gõ gì (hoặc chỉ số 0) thì trả chuỗi rỗng.
 */
export function localPhoneFromInput(raw: string): string {
  const text = raw.trim();
  let digits = text.replace(/\D/g, "");
  if (text.startsWith("+") || digits.startsWith("00")) {
    digits = digits.replace(/^00/, "");
    if (digits && !digits.startsWith("84")) return "";
    digits = digits.slice(2);
  } else if (digits.startsWith("84") && digits.length === 11) {
    digits = digits.slice(2);
  }
  if (digits.startsWith("0")) digits = digits.slice(1);
  digits = digits.slice(0, PHONE_DIGITS_AFTER_COUNTRY_CODE);
  return digits ? `0${digits}` : "";
}

/** Độ dài tối đa của ô số giấy tờ theo loại: CCCD 12 số, loại khác 20 ký tự. */
export function documentNumberMaxLength(type: IdentityDocumentType): number {
  return type === "CCCD" ? CITIZEN_ID_LENGTH : OTHER_DOCUMENT_MAX_LENGTH;
}

/** Lọc ký tự gõ vào ô số giấy tờ: CCCD chỉ giữ số; hộ chiếu/mã định danh giữ chữ và số, không khoảng trắng. */
export function documentNumberFromInput(
  raw: string,
  type: IdentityDocumentType,
): string {
  if (type === "CCCD") return digitsOnly(raw, CITIZEN_ID_LENGTH);
  return raw.replace(/[^A-Za-z0-9]/g, "").slice(0, OTHER_DOCUMENT_MAX_LENGTH);
}

/** Nhãn ô số giấy tờ khi loại không phải CCCD (CCCD giữ nhãn sẵn có của từng form). */
export function otherDocumentLabel(
  type: IdentityDocumentType,
): string | undefined {
  if (type === "PASSPORT") return "Số hộ chiếu";
  if (type === "PERSONAL_ID") return "Mã định danh cá nhân";
  return undefined;
}

/** Quan hệ thuộc bảng quan hệ dùng chung (chuỗi rỗng khi chưa chọn thì không hợp lệ). */
export function isCareRelationship(value: string): value is CareRelationship {
  return Object.keys(CARE_RELATIONSHIP_LABELS).includes(value);
}

export function checkRelationship(value: string): string | undefined {
  return isCareRelationship(value) ? undefined : "Chọn quan hệ với bạn.";
}

export function checkFullName(value: string): string | undefined {
  const name = normalizeFullName(value);
  if (!name) return "Nhập họ và tên.";
  if (name.length > MAX_NAME_LENGTH)
    return `Họ và tên tối đa ${MAX_NAME_LENGTH} ký tự.`;
  if (!isValidPersonName(name))
    return "Họ và tên gồm ít nhất hai chữ, không có số.";
  return undefined;
}

export function checkSex(value: string): string | undefined {
  return value ? undefined : "Chọn giới tính.";
}

/** Ô số điện thoại giữ dạng nội địa "0xxxxxxxxx"; chỉ nhận di động VN (03/05/07/08/09). */
export function checkPhone(value: string): string | undefined {
  const phone = normalizePhone(value);
  if (!phone) return "Nhập số điện thoại.";
  return isValidVietnamMobile(phone)
    ? undefined
    : "Nhập số di động Việt Nam: 9 chữ số sau +84, bắt đầu bằng 3, 5, 7, 8 hoặc 9.";
}

export function checkAddress(value: string): string | undefined {
  const address = value.trim();
  if (!address) return "Nhập địa chỉ.";
  if (address.length > MAX_ADDRESS_LENGTH)
    return `Địa chỉ tối đa ${MAX_ADDRESS_LENGTH} ký tự.`;
  return undefined;
}

const DOCUMENT_ERRORS: Record<IdentityDocumentType, string> = {
  CCCD: "CCCD gồm đúng 12 chữ số.",
  PERSONAL_ID: "Mã định danh gồm 6–20 chữ hoặc số, không có khoảng trắng.",
  PASSPORT: "Số hộ chiếu gồm 6–20 chữ hoặc số, không có khoảng trắng.",
};

/** Số giấy tờ tùy chọn, kiểm theo loại giấy tờ (hồ sơ tạo trên web là CCCD, hồ sơ lễ tân có thể là hộ chiếu). */
export function checkCitizenId(
  value: string,
  type: IdentityDocumentType = "CCCD",
): string | undefined {
  const number = value.trim();
  if (!number) return undefined;
  return isValidIdentityDocumentNumber(type, number)
    ? undefined
    : DOCUMENT_ERRORS[type];
}

/** Số giấy tờ bắt buộc cho hồ sơ "Bản thân" (đặt lịch cần đủ thông tin); hồ sơ người thân / khách quầy vẫn tùy chọn. */
export function checkRequiredCitizenId(
  value: string,
  type: IdentityDocumentType = "CCCD",
): string | undefined {
  if (value.trim()) return checkCitizenId(value, type);
  return type === "CCCD" ? "Nhập số CCCD." : "Nhập số giấy tờ.";
}

export function checkEmail(value: string): string | undefined {
  const email = value.trim();
  if (!email) return undefined;
  if (email.length > MAX_EMAIL_LENGTH)
    return `Email tối đa ${MAX_EMAIL_LENGTH} ký tự.`;
  return isValidEmail(email)
    ? undefined
    : "Email chưa đúng định dạng, ví dụ ten@example.com.";
}
