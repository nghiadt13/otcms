import { todayIsoDate } from "@/lib/format/formatDate";

// Kiểm tra form hoàn tiền khi bác sĩ không khám được. Chỉ để báo lỗi sớm trên giao diện;
// BE kiểm tra lại toàn bộ (ngày nhận, OTP, tài khoản) trước khi ghi.

/** Ngày đến quầy nhận tiền: từ ngày mai, không Thứ 7/Chủ nhật. */
export function validatePatientRefundDate(
  value: string,
  today: string = todayIsoDate(),
): string | null {
  if (!value) return "Vui lòng chọn ngày đến nhận hoàn tiền.";
  if (value <= today) return "Ngày đến nhận hoàn tiền phải sau ngày hôm nay.";
  const [y, m, d] = value.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (day === 0 || day === 6) {
    return "Không thể chọn Thứ 7 hoặc Chủ nhật để đến nhận hoàn tiền.";
  }
  return null;
}

export const ACCOUNT_NAME_MAX_LENGTH = 70;

/** Chỉ giữ chữ số (người dùng hay dán số tài khoản có dấu cách hoặc gạch nối). */
export const normalizeAccountNumber = (value: string): string =>
  value.replace(/\D/g, "").slice(0, 19);

/**
 * Tên chủ tài khoản như ngân hàng in: viết hoa, bỏ dấu tiếng Việt, chỉ chữ A–Z và một dấu cách
 * giữa các từ. Không cắt dấu cách cuối để người dùng gõ tiếp được từ sau.
 */
export function normalizeAccountName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "D")
    .toUpperCase()
    .replace(/[^A-Z ]/g, "")
    .replace(/ {2,}/g, " ")
    .replace(/^ /, "")
    .slice(0, ACCOUNT_NAME_MAX_LENGTH);
}

export type BankAccountFields = {
  bankBin: string;
  accountNumber: string;
  accountName: string;
};

export type BankAccountErrors = Partial<
  Record<keyof BankAccountFields, string>
>;

export function validateBankAccount(
  fields: BankAccountFields,
): BankAccountErrors {
  const errors: BankAccountErrors = {};
  if (!fields.bankBin) errors.bankBin = "Vui lòng chọn ngân hàng.";
  if (!/^\d{6,19}$/.test(fields.accountNumber))
    errors.accountNumber = "Số tài khoản gồm 6 đến 19 chữ số.";
  if (!fields.accountName.trim())
    errors.accountName = "Vui lòng nhập tên chủ tài khoản.";
  return errors;
}

/** "****6789": chỉ để nhắc lại trên màn hình, số đầy đủ chỉ gửi BE. */
export const maskAccountNumber = (accountNumber: string): string =>
  `****${accountNumber.slice(-4)}`;
