// Số trang trên URL tối đa để (trang - 1) * size không vượt INT của BE.
const MAX_PAGE = 178956970;

/**
 * Đọc `?page=` (đánh số từ 1 trên URL) và đổi sang chỉ số trang 0-based của API.
 * Chỉ nhận chuỗi toàn chữ số (không "2abc", "1e2", "0x1"); thiếu, sai, bằng 0,
 * quá lớn hoặc là mảng thì về trang đầu.
 */
export function readPageIndex(value: string | string[] | undefined): number {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return 0;
  const parsed = Number(value);
  return parsed >= 1 && parsed <= MAX_PAGE ? parsed - 1 : 0;
}
