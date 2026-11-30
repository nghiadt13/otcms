// Họ tên người: bắt đầu bằng chữ cái; sau đó chữ cái (mọi bộ chữ, nên có dấu tiếng Việt), dấu kết hợp,
// khoảng trắng và . ' - . Số và ký hiệu như ! @ # $ % không hợp lệ. Bản sao ở backend:
// common/validation/PersonNameFormat.java.
const NAME_PATTERN = /^\p{L}[\p{L}\p{M} .'’-]*$/u;

export const MIN_PERSON_NAME_LENGTH = 2;
export const MAX_PERSON_NAME_LENGTH = 100;

/** `name` đã bỏ khoảng trắng hai đầu. */
export function isValidPersonName(name: string): boolean {
  const length = [...name].length;
  return (
    length >= MIN_PERSON_NAME_LENGTH &&
    length <= MAX_PERSON_NAME_LENGTH &&
    NAME_PATTERN.test(name)
  );
}
