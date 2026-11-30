// Số giấy tờ định danh theo loại: CCCD đúng 12 chữ số; CMND/định danh cá nhân và hộ chiếu là
// 6–20 chữ hoặc số, không khoảng trắng và ký hiệu. Bản sao ở backend:
// common/validation/IdentityDocumentFormat.java.
const CCCD_PATTERN = /^\d{12}$/;
const OTHER_PATTERN = /^[A-Za-z0-9]{6,20}$/;

/** `number` đã bỏ khoảng trắng hai đầu, không rỗng. */
export function isValidIdentityDocumentNumber(
  type: string,
  number: string,
): boolean {
  return (type === "CCCD" ? CCCD_PATTERN : OTHER_PATTERN).test(number);
}
