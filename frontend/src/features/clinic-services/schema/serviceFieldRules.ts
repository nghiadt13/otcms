import type { MsgCode } from "@/lib/api/apiError";
import { parseDecimal, type IndicatorDraft } from "./serviceFormDraft";
export type FieldErrorMap = Record<string, MsgCode>;
// Chỉ số xét nghiệm: tên ≤ 100, đơn vị ≤ 20 ký tự (khớp BE ClinicServiceValidation); ngưỡng |giá trị| ≤ 1e9.
export const INDICATOR_NAME_MAX = 100;
export const INDICATOR_UNIT_MAX = 20;
export const INDICATOR_RANGE_ABS_MAX = 1_000_000_000;
export function validateIndicators(rows: IndicatorDraft[]): FieldErrorMap {
  const errors: FieldErrorMap = {};
  if (!rows.length) errors.indicators = "MSG-66";
  const seenNames = new Set<string>();
  rows.forEach((row, index) => {
    const prefix = `indicators[${index}]`;
    const name = row.name.trim();
    // Tên chỉ số bắt buộc, tối đa 100 ký tự, không trùng trong cùng dịch vụ.
    if (!name || name.length > INDICATOR_NAME_MAX)
      errors[`${prefix}.name`] = "MSG-66";
    else if (seenNames.has(name.toLocaleLowerCase("vi")))
      errors[`${prefix}.name`] = "MSG-66";
    seenNames.add(name.toLocaleLowerCase("vi"));
    const unit = row.unit.trim();
    if (!unit || unit.length > INDICATOR_UNIT_MAX)
      errors[`${prefix}.unit`] = "MSG-66";
    for (const key of ["refMale", "refFemale"] as const) {
      const min = parseDecimal(row[key].min),
        max = parseDecimal(row[key].max);
      if (!Number.isFinite(min) || Math.abs(min) > INDICATOR_RANGE_ABS_MAX)
        errors[`${prefix}.${key}.min`] = "MSG-66";
      if (
        !Number.isFinite(max) ||
        Math.abs(max) > INDICATOR_RANGE_ABS_MAX ||
        min >= max
      )
        errors[`${prefix}.${key}.max`] = "MSG-66";
    }
  });
  return errors;
}

// Giới hạn khớp BE (ServiceRequest, ClinicServiceValidation). Giá VND: số nguyên > 0, tối đa 10 chữ số.
export const SERVICE_NAME_MAX = 160;
export const SERVICE_DESCRIPTION_MAX = 2000;
export const SERVICE_PATIENT_NOTE_MAX = 1000;
export const SERVICE_DURATION_MAX_MINUTES = 480;
export const SERVICE_BUFFER_MAX_MINUTES = 120;
export const SERVICE_PRICE_MAX = 9999999999;

export type ServiceBasicsInput = {
  name: string;
  price: string;
  duration: string;
  buffer: string;
  description: string;
  patientNote: string;
};
export type ServiceBasicsErrors = Partial<
  Record<
    "name" | "price" | "duration" | "buffer" | "description" | "patientNote",
    string
  >
>;

const WHOLE_NUMBER = /^\d+$/;

/** Kiểm tra từng ô cơ bản của form dịch vụ; trả thông báo theo ô (rỗng = hợp lệ). */
export function validateServiceBasics(
  input: ServiceBasicsInput,
): ServiceBasicsErrors {
  const errors: ServiceBasicsErrors = {};
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2) errors.name = "Tên dịch vụ cần ít nhất 2 ký tự.";
  else if (name.length > SERVICE_NAME_MAX)
    errors.name = `Tên dịch vụ tối đa ${SERVICE_NAME_MAX} ký tự.`;
  else if (!/[\p{L}\p{N}]/u.test(name))
    errors.name = "Tên dịch vụ cần có ít nhất một chữ hoặc số.";

  const price = input.price.trim();
  if (!WHOLE_NUMBER.test(price))
    errors.price =
      "Giá là số nguyên đồng (VND), không có dấu chấm, dấu phẩy hay ký tự khác.";
  else if (Number(price) < 1) errors.price = "Giá phải lớn hơn 0.";
  else if (Number(price) > SERVICE_PRICE_MAX)
    errors.price = "Giá tối đa 10 chữ số.";

  const duration = input.duration.trim();
  if (
    !WHOLE_NUMBER.test(duration) ||
    Number(duration) < 1 ||
    Number(duration) > SERVICE_DURATION_MAX_MINUTES
  )
    errors.duration = `Thời lượng là số phút nguyên từ 1 đến ${SERVICE_DURATION_MAX_MINUTES}.`;

  const buffer = input.buffer.trim();
  if (!WHOLE_NUMBER.test(buffer) || Number(buffer) > SERVICE_BUFFER_MAX_MINUTES)
    errors.buffer = `Thời gian đệm là số phút nguyên từ 0 đến ${SERVICE_BUFFER_MAX_MINUTES}.`;

  if (input.description.length > SERVICE_DESCRIPTION_MAX)
    errors.description = `Mô tả tối đa ${SERVICE_DESCRIPTION_MAX} ký tự.`;
  if (input.patientNote.length > SERVICE_PATIENT_NOTE_MAX)
    errors.patientNote = `Lưu ý tối đa ${SERVICE_PATIENT_NOTE_MAX} ký tự.`;
  return errors;
}
