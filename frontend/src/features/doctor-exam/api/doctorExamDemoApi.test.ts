import { beforeEach, describe, expect, it } from "vitest";
import { doctorDemoApi, resetDoctorDemo } from "./doctorExamDemoApi";

// Bản demo mô phỏng các luật chính của BE; test này giữ cho bản xem thử không lệch luật R3.
beforeEach(() => {
  resetDoctorDemo();
});

// Bản ghi khám đủ trường để hoàn thành (cùng luật validateForCompletion với form và live).
const exam = {
  reasonForVisit: "Đau",
  symptoms: "Tê",
  examinationFindings: "Lasegue (+)",
  injuryBodySite: "Thắt lưng",
  injurySide: "LEFT" as const,
  injuryMechanism: "Ngã",
  injuryDescription: "Đau lan xuống chân",
  treatmentDirections: ["PHYSICAL_THERAPY" as const],
  diagnoses: [{ code: "M51.2", type: "PRIMARY" as const }],
};

describe("luồng khám trên bản demo", () => {
  it("bác sĩ kết thúc lượt được trên bản demo: chỉ khi phần khám hoàn tất và không còn chỉ định chờ", async () => {
    expect(doctorDemoApi.finishVisit).toEqual(expect.any(Function));
    expect(doctorDemoApi.capabilities).not.toHaveProperty("closeWithEvidence");
    const waiting = await doctorDemoApi.getVisitContext("demo-visit-1");
    await expect(doctorDemoApi.finishVisit(waiting)).rejects.toMatchObject({
      code: "MSG-42",
    });
    const context = await doctorDemoApi.getVisitContext("demo-visit-3");
    await expect(doctorDemoApi.finishVisit(context)).rejects.toMatchObject({
      code: "MSG-42",
    });
    const [mri] = await doctorDemoApi.listOrders("demo-visit-3");
    await doctorDemoApi.cancelOrder(mri, "CLINIC_UNABLE", "Máy đang bảo trì");
    await doctorDemoApi.finishVisit(context);
    expect((await doctorDemoApi.getVisitContext("demo-visit-3")).status).toBe(
      "COMPLETED",
    );
  });

  it("sửa kết quả cần lý do, tạo phiên bản mới và đánh dấu bản cũ đã thay thế; chỉ với lượt đã hoàn tất", async () => {
    await expect(
      doctorDemoApi.amendResult("demo-visit-2", "Nhầm"),
    ).rejects.toMatchObject({
      code: "MSG-42",
    });
    await expect(
      doctorDemoApi.amendResult("demo-visit-4", " "),
    ).rejects.toMatchObject({
      code: "MSG-39",
    });
    const sheets = await doctorDemoApi.amendResult(
      "demo-visit-4",
      "Sửa chẩn đoán",
    );
    expect(sheets.map((s) => [s.version, s.status])).toEqual([
      [1, "REPLACED"],
      [2, "CURRENT"],
    ]);
  });

  it("khám phải có chẩn đoán chính mới hoàn thành; lời dặn cần bản ghi khám trước", async () => {
    await expect(
      doctorDemoApi.saveExamination(
        "demo-visit-1",
        { ...exam, diagnoses: [] },
        "complete",
      ),
    ).rejects.toMatchObject({ code: "MSG-39" });
    const advice = {
      homeCareAdvice: "Nghỉ",
      activityAdvice: "",
      rehabilitationAdvice: "",
      warningSigns: "",
      followUpRecommendation: "",
    };
    await expect(
      doctorDemoApi.saveAdvice("demo-visit-1", advice),
    ).rejects.toMatchObject({
      code: "MSG-41",
    });
    await doctorDemoApi.saveExamination("demo-visit-1", exam, "draft");
    expect(
      (await doctorDemoApi.saveAdvice("demo-visit-1", advice)).version,
    ).toBe(1);
  });

  it("chỉ định mới đi từ chờ thanh toán sang đã thanh toán rồi có kết quả theo thời gian; hủy được khi chưa có ảnh", async () => {
    const catalog = await doctorDemoApi.listCatalog();
    const lab = catalog.find((s) => s.kind === "LABORATORY")!;
    const [created] = await doctorDemoApi.submitOrders(
      "demo-visit-1",
      [
        {
          serviceId: lab.id,
          clinicalReason: "Viêm?",
          bodyArea: "",
          instructions: "",
        },
      ],
      catalog,
      "key",
      true,
    );
    expect(created).toMatchObject({
      status: "PENDING_PAYMENT",
      round: 1,
      kind: "LABORATORY",
    });
    expect((await doctorDemoApi.getVisitContext("demo-visit-1")).status).toBe(
      "WAITING_FOR_EXAMINATION",
    );

    await doctorDemoApi.cancelOrder(created, "CLINIC_UNABLE", "Thay chỉ định");
    const [after] = await doctorDemoApi.listOrders("demo-visit-1");
    expect(after.status).toBe("CANCELLED");
  });
});

describe("canonical demo compatibility", () => {
  it("findings review/draft/completion leaves the visit open for the doctor to finish", async () => {
    const visitId = "demo-visit-2";
    await doctorDemoApi.saveExamination(visitId, exam, "complete");
    const [order] = await doctorDemoApi.listOrders(visitId);
    expect(order.imaging?.reviewed).toBe(false);
    await doctorDemoApi.saveFindings(order, "Released finding");
    const [reviewed] = await doctorDemoApi.listOrders(visitId);
    expect(reviewed.imaging).toMatchObject({
      reviewed: true,
      findingsCompleted: false,
    });
    await doctorDemoApi.completeFindings(reviewed, "Released finding", null);
    expect(
      (await doctorDemoApi.listOrders(visitId))[0].imaging?.findingsCompleted,
    ).toBe(true);
    expect((await doctorDemoApi.getVisitContext(visitId)).status).not.toBe(
      "COMPLETED",
    );
  });
  it("versioned canonical drafts issue once and become immutable", async () => {
    const value = {
      id: null,
      version: 0,
      status: "DRAFT" as const,
      issuedAt: null,
      lines: [
        {
          medicine: "Medicine",
          dose: "1 tablet",
          frequency: "Twice daily",
          usage: "After meals",
        },
      ],
    };
    const draft = await doctorDemoApi.savePrescription(
      "demo-visit-1",
      value,
      false,
    );
    expect(draft).toMatchObject({ version: 1, lines: value.lines });
    expect(draft.id).not.toBeNull();
    await expect(
      doctorDemoApi.savePrescription("demo-visit-1", value, false),
    ).rejects.toMatchObject({ status: 409 });
    const issued = await doctorDemoApi.savePrescription(
      "demo-visit-1",
      draft,
      true,
    );
    expect(issued).toMatchObject({
      status: "ISSUED",
      version: 3,
      lines: value.lines,
    });
    await expect(
      doctorDemoApi.savePrescription("demo-visit-1", issued, false),
    ).rejects.toMatchObject({ status: 409 });
  });
});
