import {
  isPasswordTooLong,
  isPasswordValid,
} from "@/lib/domain/passwordPolicy";

/** Câu lỗi đổi mật khẩu theo chính sách BR-04 (8–64 ký tự, có chữ và số), hoặc null khi hợp lệ. */
export function passwordChangeError(
  current: string,
  next: string,
  confirm: string,
): string | null {
  if (!current) return "Nhập mật khẩu hiện tại.";
  if (isPasswordTooLong(next)) return "Mật khẩu mới tối đa 64 ký tự.";
  if (!isPasswordValid(next))
    return "Mật khẩu mới cần ít nhất 8 ký tự, có chữ cái và chữ số.";
  if (next === current) return "Mật khẩu mới phải khác mật khẩu hiện tại.";
  if (!confirm || next !== confirm)
    return "Mật khẩu nhập lại chưa khớp với mật khẩu mới.";
  return null;
}
