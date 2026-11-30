// Kết luận hình ảnh (UC42) và tệp PDF báo cáo (UC-50): giới hạn khớp BE để lỗi hiện ngay tại ô nhập.

/** Khớp @Size(max = 20000) của SaveFindingsDraftRequest (BE). */
export const FINDINGS_TEXT_MAX_LENGTH = 20000;

/** Khớp spring.servlet.multipart.max-file-size: 2MB (application.yml). */
export const REPORT_PDF_MAX_BYTES = 2 * 1024 * 1024;

export function findingsTextProblem(text: string): string | undefined {
  if (text.length > FINDINGS_TEXT_MAX_LENGTH)
    return `Kết luận tối đa ${FINDINGS_TEXT_MAX_LENGTH} ký tự.`;
  return undefined;
}

export function reportFileProblem(
  file: Pick<File, "type" | "size">,
): string | undefined {
  if (file.type !== "application/pdf") return "Tệp báo cáo phải là PDF.";
  if (file.size > REPORT_PDF_MAX_BYTES) return "Tệp PDF tối đa 2 MB.";
  return undefined;
}
