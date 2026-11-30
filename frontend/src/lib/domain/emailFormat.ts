// Một định dạng email duy nhất cho cả frontend (bản sao ở backend: common/validation/EmailFormat.java).
// Phần tên: chữ, số; các dấu "." "_" "+" "-" chỉ nằm GIỮA hai ký tự chữ/số (không đầu, không cuối, không liền nhau).
// Phần miền: các nhãn chữ/số, "-" chỉ ở giữa nhãn; đuôi miền ít nhất 2 chữ cái. Không khoảng trắng, không ký tự lạ (!#$%...).
const EMAIL_PATTERN =
  /^(?=.{1,64}@)[A-Za-z0-9]+(?:[._+-][A-Za-z0-9]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

export const MAX_EMAIL_LENGTH = 254;

/** `value` đã bỏ khoảng trắng hai đầu; khoảng trắng bên trong làm email không hợp lệ. */
export function isValidEmail(value: string): boolean {
  return value.length <= MAX_EMAIL_LENGTH && EMAIL_PATTERN.test(value);
}
