import { describe, expect, it } from "vitest";
import { EMPTY_EXAMINATION } from "../schema/examinationRules";
import {
  advicePayload,
  examinationPayload,
  toExamination,
  type ExaminationDto,
} from "./doctorExamLiveClinical";

describe("chuỗi nhập được bỏ khoảng trắng hai đầu khi gửi (C-10)", () => {
  it("ghi nhận khám và lời dặn gửi giá trị đã trim", () => {
    const exam = examinationPayload({
      ...EMPTY_EXAMINATION,
      reasonForVisit: "  Đau gối ",
      symptoms: "   ",
      examinationFindings: " Sưng ",
    });
    expect(exam).toMatchObject({
      reasonForVisit: "Đau gối",
      symptoms: "",
      examinationFindings: "Sưng",
    });
    const advice = advicePayload({
      homeCareAdvice: "  Nghỉ  ",
      activityAdvice: "   ",
      rehabilitationAdvice: "",
      warningSigns: " ",
      followUpRecommendation: " Tái khám ",
      followUpDate: "",
    });
    expect(advice).toMatchObject({
      homeCareAdvice: "Nghỉ",
      activityAdvice: "",
      warningSigns: "",
      followUpRecommendation: "Tái khám",
    });
  });
});

describe("chấn thương và hướng điều trị trên API khám (UC37, UC42)", () => {
  it("bên và hướng điều trị chưa có thì gửi null", () => {
    expect(
      examinationPayload({ ...EMPTY_EXAMINATION, reasonForVisit: "Đau" }),
    ).toMatchObject({ injurySide: null, treatmentDirections: null });
  });

  it("gửi đúng tên trường BE và không còn đối tượng injuryType", () => {
    const payload = examinationPayload({
      ...EMPTY_EXAMINATION,
      injuryBodySite: "Gối",
      injurySide: "RIGHT",
      injuryMechanism: "Ngã",
      injuryDescription: "Sưng",
      treatmentDirections: ["HOME_CARE"],
    });
    expect(payload).toMatchObject({
      injuryBodySite: "Gối",
      injurySide: "RIGHT",
      injuryMechanism: "Ngã",
      injuryDescription: "Sưng",
      treatmentDirections: ["HOME_CARE"],
    });
    expect(payload).not.toHaveProperty("injuryType");
  });

  it("bản nháp chỉ có vị trí vẫn gửi được, bên là null", () => {
    expect(
      examinationPayload({ ...EMPTY_EXAMINATION, injuryBodySite: "Gối" }),
    ).toMatchObject({ injuryBodySite: "Gối", injurySide: null });
  });

  it("đọc lại từ BE vào các trường phẳng của form", () => {
    const dto: ExaminationDto = {
      reasonForVisit: "Đau",
      symptoms: "Sưng",
      examinationFindings: "Tràn dịch",
      injuryBodySite: "Gối",
      injurySide: "BOTH",
      injuryMechanism: "Ngã",
      injuryDescription: "Sưng",
      treatmentDirections: ["PHYSICAL_THERAPY"],
      status: "COMPLETED",
      diagnoses: [{ code: "M17.1", type: "PRIMARY" }],
      version: 2,
    };
    expect(toExamination(dto)).toMatchObject({
      injuryBodySite: "Gối",
      injurySide: "BOTH",
      injuryMechanism: "Ngã",
      injuryDescription: "Sưng",
      treatmentDirections: ["PHYSICAL_THERAPY"],
    });
  });

  it("bỏ các hướng điều trị cũ không còn trên form khi đọc từ BE", () => {
    const dto: ExaminationDto = {
      reasonForVisit: "Đau",
      symptoms: "Sưng",
      examinationFindings: "Tràn dịch",
      injuryBodySite: "Gối",
      injurySide: "BOTH",
      injuryMechanism: "Ngã",
      injuryDescription: "Sưng",
      treatmentDirections: ["MEDICATION", "HOME_CARE", "PROCEDURE_ELSEWHERE"],
      status: "DRAFT",
      diagnoses: [],
      version: 1,
    };
    expect(toExamination(dto).treatmentDirections).toEqual(["HOME_CARE"]);
  });
});
