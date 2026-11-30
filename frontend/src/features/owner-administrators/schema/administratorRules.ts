import {
  isPasswordTooLong,
  isPasswordValid,
} from "@/lib/domain/passwordPolicy";

// Tên đăng nhập Admin dùng cùng quy tắc với tài khoản nhân viên (accounts/schema/accountFieldRules.ts;
// feature không import chéo nên giữ bản sao): chữ thường, số, "." hoặc "_", 4–30 ký tự, không khoảng trắng.
// Giá trị gửi đi đã trim (xem AdministratorCredentialDialog).
const USERNAME_PATTERN = /^[a-z0-9._]{4,30}$/;
export const USERNAME_HINT =
  "Chữ thường, số, dấu chấm hoặc gạch dưới; 4–30 ký tự.";
export const PASSWORD_HINT = "Từ 8 đến 64 ký tự, gồm chữ và số.";

export function validateAdministratorUsername(
  value: string,
): string | undefined {
  const name = value.trim();
  if (!name) return "Nhập tên đăng nhập.";
  if (!USERNAME_PATTERN.test(name))
    return `Tên đăng nhập chưa đúng quy tắc. ${USERNAME_HINT}`;
  return undefined;
}

/** Mật khẩu khởi tạo: báo đúng nguyên nhân (quá dài khác với thiếu chữ/số). */
export function validateAdministratorPassword(
  value: string,
): string | undefined {
  if (isPasswordTooLong(value)) return "Mật khẩu chưa đạt. Tối đa 64 ký tự.";
  if (!isPasswordValid(value)) return `Mật khẩu chưa đạt. ${PASSWORD_HINT}`;
  return undefined;
}
