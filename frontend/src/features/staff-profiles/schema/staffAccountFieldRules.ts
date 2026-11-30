import {
  isPasswordTooLong,
  isPasswordValid,
} from "@/lib/domain/passwordPolicy";

// Quy tắc tạo tài khoản nhân viên: cùng endpoint với màn Tài khoản (accounts/schema/accountFieldRules.ts;
// feature không import chéo nên giữ bản sao). Tên đăng nhập: chữ thường, số, "." hoặc "_", 4–30 ký tự.
const USERNAME_PATTERN = /^[a-z0-9._]{4,30}$/;
export const USERNAME_HINT =
  "Chữ thường, số, dấu chấm hoặc gạch dưới; 4–30 ký tự.";
export const PASSWORD_HINT = "Từ 8 đến 64 ký tự, gồm chữ và số.";

export const validateStaffAccountUsername = (value: string): string | null =>
  USERNAME_PATTERN.test(value.trim())
    ? null
    : `Tên đăng nhập chưa đúng quy tắc. ${USERNAME_HINT}`;

export const validateStaffAccountPassword = (value: string): string | null => {
  if (isPasswordTooLong(value)) return "Mật khẩu chưa đạt. Tối đa 64 ký tự.";
  return isPasswordValid(value) ? null : `Mật khẩu chưa đạt. ${PASSWORD_HINT}`;
};
