// Chuẩn số điện thoại dùng chung (mirror của backend common/validation/PhoneFormat.java).
// Di động VN: 10 số, đầu 03/05/07/08/09. "+84", "84", "0084" hoặc "0" đầu đều quy về dạng nội địa.
// Chỉ cho chữ số, khoảng trắng, "." "-" "(" ")" và dấu "+" ở đầu; mọi ký tự khác bị từ chối.

const ALLOWED_CHARS = /^\+?[\d\s().-]+$/;
const MOBILE = /^0[35789]\d{8}$/;
// Đường dây bàn: 02 + mã vùng + số thuê bao (10-11 số); tổng đài 1800/1900 + 4-6 số.
const LANDLINE = /^02\d{8,9}$/;
const SERVICE_LINE = /^1[89]00\d{4,6}$/;

/**
 * Quy về dạng nội địa "0xxxxxxxxx". Trả null khi có ký tự lạ hoặc không còn chữ số nào
 * (ví dụ "abc", "--------"). Không kiểm tra đầu số: dùng isValid* bên dưới.
 */
export function toDomesticPhone(raw: string): string | null {
  const text = raw.trim();
  if (!ALLOWED_CHARS.test(text)) return null;
  let digits = text.replace(/\D/g, "");
  if (!digits) return null;
  if (text.startsWith("+") || digits.startsWith("00")) {
    digits = digits.replace(/^00/, "");
    if (digits.startsWith("84")) digits = `0${digits.slice(2)}`;
    else return null; // mã nước khác 84: không nhận
  } else if (digits.startsWith("84") && digits.length === 11) {
    digits = `0${digits.slice(2)}`;
  }
  return digits;
}

/** Di động VN 10 số: dùng cho bệnh nhân, người thân, lễ tân, nhân viên. */
export function isValidVietnamMobile(raw: string): boolean {
  const phone = toDomesticPhone(raw);
  return phone !== null && MOBILE.test(phone);
}

/** Số liên hệ công khai của phòng khám: di động, đường dây bàn hoặc tổng đài 1800/1900. */
export function isValidHotline(raw: string): boolean {
  const phone = toDomesticPhone(raw);
  if (phone === null) return false;
  return MOBILE.test(phone) || LANDLINE.test(phone) || SERVICE_LINE.test(phone);
}
