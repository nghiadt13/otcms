/** Rút gọn mã chỉ định dạng `<PREFIX>-<UUID/hex>` để hiển thị; mã gốc vẫn là khóa API/DB. */
export function formatOrderCode(code: string): string {
  const separator = code.indexOf("-");
  const prefix = separator > 0 ? code.slice(0, separator) : "";
  const identifier = separator > 0 ? code.slice(separator + 1) : "";
  const compactIdentifier = identifier.replaceAll("-", "");

  if (/^[A-Z]{2,}$/i.test(prefix) && /^[A-Z0-9]+$/i.test(compactIdentifier)) {
    return `${prefix.toUpperCase()}-${compactIdentifier.slice(0, 8).toUpperCase()}`;
  }

  return code;
}
