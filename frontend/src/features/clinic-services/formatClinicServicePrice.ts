// Giá VND là số nguyên dương (BE chặn giá 0 và phần lẻ), nên không còn nhánh "giá 0 = chưa cập nhật".
const formatter = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 0,
});

/** Giá thiếu hoặc không phải số hữu hạn thì không in "0 ₫" mà mời liên hệ phòng khám. */
export function formatClinicServicePrice(
  price: number | null | undefined,
): string {
  if (price == null || !Number.isFinite(price)) return "Liên hệ để biết giá";
  return `${formatter.format(price)} ₫`;
}
