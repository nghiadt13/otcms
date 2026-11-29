import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/apiError";
import { LaboratoryResultDraft } from "./LaboratoryResultDraft";

const apiRequest = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@/lib/api/client", () => ({ apiRequest }));
vi.mock("sonner", () => ({ toast }));

beforeEach(() => {
  apiRequest.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  apiRequest.mockResolvedValue({
    values: [
      {
        indicator: "CRP (Protein phản ứng C)",
        value: "",
        unit: "mg/L",
        referenceRange: "0 - 5",
        comment: "",
        abnormal: null,
      },
    ],
  });
});

describe("LaboratoryResultDraft result validation", () => {
  it("does not show a validation warning for an untouched empty result", async () => {
    render(<LaboratoryResultDraft orderId="order-1" />);
    const result = await screen.findByLabelText("Kết quả");

    expect(result).toHaveValue("");
    expect(result).toHaveAttribute("inputmode", "decimal");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lưu bản nháp" })).toBeDisabled();
  });

  it("keeps a legacy invalid draft visible and waits for interaction before warning", async () => {
    apiRequest.mockResolvedValueOnce({
      values: [
        {
          indicator: "CRP (Protein phản ứng C)",
          value: "legacy text",
          unit: "mg/L",
          referenceRange: "0 - 5",
          comment: "",
          abnormal: null,
        },
      ],
    });
    render(<LaboratoryResultDraft orderId="order-1" />);
    const result = await screen.findByLabelText("Kết quả");

    expect(result).toHaveValue("legacy text");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.blur(result);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Kết quả phải là số không âm",
    );
  });

  it("blocks saving a negative result and explains the constraint", async () => {
    render(<LaboratoryResultDraft orderId="order-1" />);
    const result = await screen.findByLabelText("Kết quả");

    expect(result).toHaveAttribute("type", "text");
    fireEvent.change(result, { target: { value: "-3.5" } });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Kết quả phải là số không âm",
    );
    expect(screen.getByRole("button", { name: "Lưu bản nháp" })).toBeDisabled();
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it("allows a non-negative decimal result to be saved", async () => {
    render(<LaboratoryResultDraft orderId="order-1" />);
    const result = await screen.findByLabelText("Kết quả");
    fireEvent.change(result, { target: { value: "3.5" } });

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Lưu bản nháp" }),
      ).toBeEnabled(),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("does not save alphabetic input", async () => {
    render(<LaboratoryResultDraft orderId="order-1" />);
    const result = await screen.findByLabelText("Kết quả");
    fireEvent.change(result, { target: { value: "abc" } });

    expect(screen.getByRole("button", { name: "Lưu bản nháp" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Kết quả phải là số không âm",
    );
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it("shows a required message only after an empty result is touched", async () => {
    render(<LaboratoryResultDraft orderId="order-1" />);
    const result = await screen.findByLabelText("Kết quả");

    fireEvent.focus(result);
    fireEvent.blur(result);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Vui lòng nhập kết quả.",
    );
  });
});

describe("LaboratoryResultDraft approved correction flow", () => {
  const approvedValues = [
    {
      indicator: "CRP (Protein phản ứng C)",
      value: "3.5",
      unit: "mg/L",
      referenceRange: "0 - 5",
      comment: "Ổn định",
      abnormal: false,
    },
  ];

  it("loads /result in approved mode and hides draft actions", async () => {
    apiRequest.mockResolvedValueOnce({ values: approvedValues });
    render(<LaboratoryResultDraft orderId="order-1" approved />);

    expect(
      await screen.findByRole("heading", {
        name: "Kết quả xét nghiệm đã gửi bác sĩ",
      }),
    ).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith(
      "/api/v1/laboratory/orders/order-1/result",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.getByLabelText("Kết quả")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Sửa kết quả" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Lưu bản nháp" }),
    ).not.toBeInTheDocument();
  });

  it("requires a non-blank reason before saving a correction", async () => {
    apiRequest.mockResolvedValueOnce({ values: approvedValues });
    render(<LaboratoryResultDraft orderId="order-1" approved />);

    fireEvent.click(await screen.findByRole("button", { name: "Sửa kết quả" }));

    const reason = screen.getByLabelText("Lý do sửa");
    const saveButton = screen.getByRole("button", { name: "Lưu sửa kết quả" });
    expect(reason).toBeRequired();
    expect(saveButton).toBeDisabled();

    fireEvent.change(reason, { target: { value: "   " } });
    expect(saveButton).toBeDisabled();

    fireEvent.change(reason, { target: { value: "Nhập nhầm giá trị" } });
    expect(saveButton).toBeEnabled();
  });

  it("posts { reason, values } and toasts MSG-45 on correction success", async () => {
    const updatedValues = [
      {
        ...approvedValues[0],
        value: "6.2",
        abnormal: true,
      },
    ];
    apiRequest
      .mockResolvedValueOnce({ values: approvedValues })
      .mockResolvedValueOnce({ values: updatedValues });

    render(<LaboratoryResultDraft orderId="order-1" approved />);

    fireEvent.click(await screen.findByRole("button", { name: "Sửa kết quả" }));
    fireEvent.change(screen.getByLabelText("Kết quả"), {
      target: { value: "6.2" },
    });
    fireEvent.change(screen.getByLabelText("Trạng thái chỉ số"), {
      target: { value: "abnormal" },
    });
    fireEvent.change(screen.getByLabelText("Lý do sửa"), {
      target: { value: "  Nhập nhầm từ máy  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu sửa kết quả" }));

    await waitFor(() =>
      expect(apiRequest).toHaveBeenNthCalledWith(
        2,
        "/api/v1/laboratory/orders/order-1/result-corrections",
        {
          method: "POST",
          body: JSON.stringify({
            reason: "Nhập nhầm từ máy",
            values: updatedValues,
          }),
        },
      ),
    );
    expect(toast.success).toHaveBeenCalledWith(
      "Thông tin cận lâm sàng đã được cập nhật.",
    );
    expect(
      await screen.findByRole("button", { name: "Sửa kết quả" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Kết quả")).toHaveValue("6.2");
  });

  it("shows MSG-42 text as first argument of toast.error on 409 MSG-42", async () => {
    apiRequest
      .mockResolvedValueOnce({ values: approvedValues })
      .mockRejectedValueOnce(new ApiError(409, { code: "MSG-42" }));

    render(<LaboratoryResultDraft orderId="order-1" approved />);

    fireEvent.click(await screen.findByRole("button", { name: "Sửa kết quả" }));
    fireEvent.change(screen.getByLabelText("Lý do sửa"), {
      target: { value: "Điều chỉnh chỉ số" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu sửa kết quả" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error.mock.calls[0]?.[0]).toBe(
      "Không thể thực hiện thao tác này với trạng thái hiện tại.",
    );
  });
});
