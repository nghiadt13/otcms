import { describe, expect, it } from "vitest";
import {
  FINDINGS_TEXT_MAX_LENGTH,
  REPORT_PDF_MAX_BYTES,
  findingsTextProblem,
  reportFileProblem,
} from "./imagingFindingsRules";

describe("kết luận hình ảnh (C-06)", () => {
  it("nhận đúng 20000 ký tự, từ 20001 trở lên báo lỗi", () => {
    expect(
      findingsTextProblem("a".repeat(FINDINGS_TEXT_MAX_LENGTH)),
    ).toBeUndefined();
    expect(
      findingsTextProblem("a".repeat(FINDINGS_TEXT_MAX_LENGTH + 1)),
    ).toMatch(/tối đa 20000 ký tự/);
  });
});

describe("tệp PDF báo cáo (C-05)", () => {
  it("chỉ nhận PDF không quá 2MB", () => {
    expect(
      reportFileProblem({
        type: "application/pdf",
        size: REPORT_PDF_MAX_BYTES,
      }),
    ).toBeUndefined();
    expect(
      reportFileProblem({ type: "application/pdf", size: 1024 }),
    ).toBeUndefined();
  });

  it("từ chối tệp không phải PDF dù nhỏ", () => {
    expect(
      reportFileProblem({
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        size: 1024,
      }),
    ).toMatch(/phải là PDF/);
  });

  it("từ chối PDF vượt 2MB", () => {
    expect(
      reportFileProblem({
        type: "application/pdf",
        size: REPORT_PDF_MAX_BYTES + 1,
      }),
    ).toMatch(/tối đa 2 MB/);
  });
});
