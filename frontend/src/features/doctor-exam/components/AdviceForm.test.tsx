import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as doctorExamApi from "../api/doctorExamApi";
import { doctorDemoApi } from "../api/doctorExamDemoApi";
import { AdviceForm } from "./AdviceForm";

vi.mock("@/lib/messages/notify", () => ({
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AdviceForm — mốc ngày tái khám dự kiến (UC42 / BR-63)", () => {
  it("cho phép chọn nhanh mốc +4 tháng chỉ với ngày (không giờ) và gửi followUpDate khi lưu", async () => {
    const user = userEvent.setup();
    const saveAdvice = vi.fn().mockResolvedValue({
      homeCareAdvice: "",
      activityAdvice: "",
      rehabilitationAdvice: "",
      warningSigns: "",
      followUpRecommendation: "",
      followUpDate: "2027-03-28",
      followUpIndicated: true,
      examinationStatus: "DRAFT",
      updatedAt: "2026-11-28T00:00:00Z",
      version: 1,
    });
    vi.spyOn(doctorExamApi, "getDoctorExamApi").mockReturnValue({
      ...doctorDemoApi,
      saveAdvice,
    });
    const onSaved = vi.fn();

    render(
      <AdviceForm
        visitId="visit-1"
        initial={null}
        disabled={false}
        onSaved={onSaved}
      />,
    );

    const saveBtn = screen.getByRole("button", { name: "Lưu lời dặn" });
    expect(saveBtn).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "+4 tháng" }));
    const dateInput = screen.getByLabelText(
      "Ngày tái khám dự kiến",
    ) as HTMLInputElement;
    expect(dateInput.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(saveBtn).toBeEnabled();

    await user.click(saveBtn);
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(saveAdvice).toHaveBeenCalledWith(
      "visit-1",
      expect.objectContaining({ followUpDate: dateInput.value }),
    );

    await user.click(screen.getByRole("button", { name: "Xóa ngày" }));
    expect(dateInput.value).toBe("");
    expect(saveBtn).toBeDisabled();
  });

  it("không lưu khi đổi ngày tái khám sang ngày đã qua", async () => {
    const user = userEvent.setup();
    const saveAdvice = vi.fn();
    vi.spyOn(doctorExamApi, "getDoctorExamApi").mockReturnValue({
      ...doctorDemoApi,
      saveAdvice,
    });

    render(
      <AdviceForm
        visitId="visit-1"
        initial={null}
        disabled={false}
        onSaved={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("Ngày tái khám dự kiến"), {
      target: { value: "2020-01-01" },
    });
    await user.click(screen.getByRole("button", { name: "Lưu lời dặn" }));
    expect(saveAdvice).not.toHaveBeenCalled();
    expect(
      screen.getByText("Ngày tái khám không được ở quá khứ."),
    ).toBeInTheDocument();
  });

  describe("ẩn ô theo hướng điều trị", () => {
    const renderWith = (
      treatmentDirections: string[] | null,
      initial: Parameters<typeof AdviceForm>[0]["initial"] = null,
    ) =>
      render(
        <AdviceForm
          visitId="visit-1"
          initial={initial}
          disabled={false}
          treatmentDirections={treatmentDirections}
          onSaved={vi.fn()}
        />,
      );

    it("chỉ hiện ô Chăm sóc tại nhà khi chọn HOME_CARE, ô Phục hồi khi chọn PHYSICAL_THERAPY", () => {
      renderWith(["MEDICATION"]);
      expect(screen.queryByLabelText("Chăm sóc tại nhà")).toBeNull();
      expect(screen.queryByLabelText("Phục hồi chức năng")).toBeNull();
      expect(
        screen.getByLabelText("Vận động và sinh hoạt"),
      ).toBeInTheDocument();
      expect(
        screen.getByLabelText("Dấu hiệu cần quay lại khám"),
      ).toBeInTheDocument();
      expect(screen.getByLabelText("Đề xuất tái khám")).toBeInTheDocument();
      expect(
        screen.getByLabelText("Ngày tái khám dự kiến"),
      ).toBeInTheDocument();
    });

    it("hiện ô tương ứng khi hướng điều trị được chọn", () => {
      renderWith(["HOME_CARE", "PHYSICAL_THERAPY"]);
      expect(screen.getByLabelText("Chăm sóc tại nhà")).toBeInTheDocument();
      expect(screen.getByLabelText("Phục hồi chức năng")).toBeInTheDocument();
    });

    it("hiện đủ ô khi chưa có ghi nhận khám", () => {
      renderWith(null);
      expect(screen.getByLabelText("Chăm sóc tại nhà")).toBeInTheDocument();
      expect(screen.getByLabelText("Phục hồi chức năng")).toBeInTheDocument();
    });

    it("không giấu ô đã có nội dung dù hướng điều trị không còn được chọn", () => {
      renderWith([], {
        homeCareAdvice: "Nghỉ ngơi",
        activityAdvice: "",
        rehabilitationAdvice: "",
        warningSigns: "",
        followUpRecommendation: "",
        followUpDate: null,
        examinationStatus: "DRAFT",
        updatedAt: null,
        version: 1,
      });
      expect(screen.getByLabelText("Chăm sóc tại nhà")).toHaveValue(
        "Nghỉ ngơi",
      );
      expect(screen.queryByLabelText("Phục hồi chức năng")).toBeNull();
    });
  });
});
