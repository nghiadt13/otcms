// Payload VietQR (chuẩn EMVCo Merchant-Presented QR của NAPAS) cho chuyển khoản tới một tài khoản.
// Tạo ngay trong trình duyệt để số tài khoản của bệnh nhân không đi qua dịch vụ QR bên ngoài.
// Cấu trúc: 00 phiên bản · 01 kiểu QR · 38 tài khoản thụ hưởng (GUID NAPAS, BIN + số TK, dịch vụ
// QRIBFTTA) · 53 tiền tệ 704 · 54 số tiền · 58 quốc gia · 62/08 nội dung · 63 CRC16.

const NAPAS_GUID = "A000000727";
/** Dịch vụ chuyển nhanh NAPAS247 tới số tài khoản. */
const TRANSFER_TO_ACCOUNT = "QRIBFTTA";
const MAX_PURPOSE_LENGTH = 50;

/** Một trường EMVCo: mã 2 số + độ dài 2 số + giá trị. */
function field(id: string, value: string): string {
  if (value.length > 99) throw new Error(`Trường ${id} quá dài.`);
  return `${id}${String(value.length).padStart(2, "0")}${value}`;
}

/** CRC-16/CCITT-FALSE (đa thức 0x1021, giá trị đầu 0xFFFF), 4 ký tự hex viết hoa. */
export function crc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Nội dung chuyển khoản: bỏ dấu, chỉ chữ/số/dấu cách, viết hoa (ngân hàng hay cắt ký tự khác). */
export function sanitizeTransferPurpose(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "D")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .replace(/ {2,}/g, " ")
    .trim()
    .slice(0, MAX_PURPOSE_LENGTH);
}

export type VietQrInput = {
  /** Mã BIN 6 số của ngân hàng thụ hưởng (NAPAS). */
  bankBin: string;
  accountNumber: string;
  /** Số tiền VND (số nguyên dương); bỏ trống thì người chuyển tự nhập. */
  amount?: number;
  purpose?: string;
};

export function buildVietQrPayload({
  bankBin,
  accountNumber,
  amount,
  purpose,
}: VietQrInput): string {
  if (!/^\d{6}$/.test(bankBin)) throw new Error("BIN ngân hàng không hợp lệ.");
  if (!/^\d{1,19}$/.test(accountNumber))
    throw new Error("Số tài khoản không hợp lệ.");
  const amountText =
    amount !== undefined && amount > 0 ? String(Math.round(amount)) : "";
  const beneficiary = field("00", bankBin) + field("01", accountNumber);
  const purposeText = purpose ? sanitizeTransferPurpose(purpose) : "";
  const body =
    field("00", "01") +
    field("01", amountText ? "12" : "11") +
    field(
      "38",
      field("00", NAPAS_GUID) +
        field("01", beneficiary) +
        field("02", TRANSFER_TO_ACCOUNT),
    ) +
    field("53", "704") +
    (amountText ? field("54", amountText) : "") +
    field("58", "VN") +
    (purposeText ? field("62", field("08", purposeText)) : "") +
    "6304";
  return body + crc16Ccitt(body);
}
