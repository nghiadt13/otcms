import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/apiError";

// Ranh giới HTTP: mọi lời gọi đi qua apiRequest; hộp thoại và lớp API chạy thật.
const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/client")>()),
  apiRequest,
}));

import { PatientRefundDialog } from "./PatientRefundDialog";
import { PatientRefundReceiptPrompt } from "./PatientRefundReceiptPrompt";

const REFUND_PATH = "/api/v1/appointments/apt-1/unavailability-refund";
const OTP_PATH = `${REFUND_PATH}/otp`;
const BANKS = [
  { bin: "970436", shortName: "VCB", name: "Ngân hàng TMCP Ngoại thương" },
  {
    bin: "970418",
    shortName: "BIDV",
    name: "Ngân hàng TMCP Đầu tư và Phát triển",
  },
];

function bodyOf(path: string): unknown {
  const call = apiRequest.mock.calls.findLast(([p]) => p === path);
  return call ? JSON.parse(call[1].body as string) : undefined;
}

function renderDialog() {
  const onSubmitted = vi.fn();
  render(
    <PatientRefundDialog
      appointmentId="apt-1"
      onClose={vi.fn()}
      onSubmitted={onSubmitted}
    />,
  );
  return { onSubmitted };
}

beforeEach(() => {
  // Thứ hai 14/12/2026: ngày mai là thứ ba.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-14T09:00:00+07:00"));
  apiRequest.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("PatientRefundDialog", () => {
  it("nhận tại phòng khám: chặn cuối tuần, gửi ngày hợp lệ kèm cách nhận COUNTER", async () => {
    apiRequest.mockResolvedValue(undefined);
    const { onSubmitted } = renderDialog();
    await userEvent.click(
      screen.getByRole("button", { name: /Nhận tại phòng khám/ }),
    );
    const date = screen.getByLabelText("Ngày đến nhận tiền");
    expect(date).toHaveAttribute("min", "2026-12-15");

    fireEvent.change(date, { target: { value: "2026-12-19" } });
    await userEvent.click(
      screen.getByRole("button", { name: "Xác nhận hoàn tiền" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Thứ 7 hoặc Chủ nhật");
    expect(apiRequest).not.toHaveBeenCalled();

    fireEvent.change(date, { target: { value: "2026-12-16" } });
    await userEvent.click(
      screen.getByRole("button", { name: "Xác nhận hoàn tiền" }),
    );
    await waitFor(() => expect(onSubmitted).toHaveBeenCalled());
    expect(bodyOf(REFUND_PATH)).toEqual({
      method: "COUNTER",
      refundDate: "2026-12-16",
    });
    expect(onSubmitted.mock.calls[0][0]).toContain("16/12/2026");
  });

  it("chuyển khoản: báo lỗi từng trường và không gửi mã khi thiếu thông tin", async () => {
    apiRequest.mockImplementation(async (path: string) =>
      path === "/api/v1/refund-banks" ? BANKS : undefined,
    );
    renderDialog();
    await userEvent.click(
      screen.getByRole("button", { name: /Nhận bằng chuyển khoản/ }),
    );
    await screen.findByRole("option", { name: /VCB/ });
    await userEvent.type(screen.getByLabelText("Số tài khoản"), "12a3");
    expect(screen.getByLabelText("Số tài khoản")).toHaveValue("123");
    await userEvent.click(screen.getByRole("button", { name: "Xác minh" }));

    expect(screen.getByText("Vui lòng chọn ngân hàng.")).toBeInTheDocument();
    expect(
      screen.getByText("Số tài khoản gồm 6 đến 19 chữ số."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Vui lòng nhập tên chủ tài khoản."),
    ).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalledWith(OTP_PATH, expect.anything());
  });

  it("chuyển khoản: xác minh OTP, mã sai báo dưới ô, sửa thông tin phải xác minh lại", async () => {
    let otpValid = false;
    apiRequest.mockImplementation(async (path: string) => {
      if (path === "/api/v1/refund-banks") return BANKS;
      if (path === OTP_PATH) return { maskedEmail: "n***@gmail.com" };
      if (path === REFUND_PATH) {
        if (!otpValid)
          throw new ApiError(400, { errorCode: "REFUND_OTP_INVALID" });
        return undefined;
      }
      throw new Error(`không có mock cho ${path}`);
    });
    const { onSubmitted } = renderDialog();
    await userEvent.click(
      screen.getByRole("button", { name: /Nhận bằng chuyển khoản/ }),
    );
    await screen.findByRole("option", { name: /VCB/ });
    await userEvent.selectOptions(screen.getByLabelText("Ngân hàng"), "970436");
    await userEvent.type(screen.getByLabelText("Số tài khoản"), "0123456789");
    await userEvent.type(
      screen.getByLabelText("Tên chủ tài khoản"),
      "Nguyễn Thị Đào",
    );
    expect(screen.getByLabelText("Tên chủ tài khoản")).toHaveValue(
      "NGUYEN THI DAO",
    );

    await userEvent.click(screen.getByRole("button", { name: "Xác minh" }));
    expect(await screen.findByText(/n\*\*\*@gmail\.com/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Gửi lại mã \(\d+s\)/ }),
    ).toBeDisabled();

    await userEvent.type(screen.getByLabelText("Mã xác minh"), "111111");
    await userEvent.click(screen.getByRole("button", { name: "Gửi" }));
    expect(
      await screen.findByText(/Mã xác minh không đúng/),
    ).toBeInTheDocument();
    expect(onSubmitted).not.toHaveBeenCalled();

    // Đã gửi OTP thì khóa chọn ảnh QR và 3 ô ngân hàng; bấm "Sửa thông tin tài khoản" mới mở khóa và hủy OTP cũ.
    expect(screen.getByLabelText("Ngân hàng")).toBeDisabled();
    expect(screen.getByLabelText("Số tài khoản")).toBeDisabled();
    expect(screen.getByLabelText("Tên chủ tài khoản")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Chọn ảnh QR từ thư viện" }),
    ).toBeDisabled();

    await userEvent.click(
      screen.getByRole("button", { name: "Sửa thông tin tài khoản" }),
    );
    expect(screen.queryByLabelText("Mã xác minh")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Số tài khoản")).toBeEnabled();
    await userEvent.type(screen.getByLabelText("Số tài khoản"), "1");
    await userEvent.click(screen.getByRole("button", { name: "Xác minh" }));
    await screen.findByLabelText("Mã xác minh");

    otpValid = true;
    await userEvent.type(screen.getByLabelText("Mã xác minh"), "654321");
    await userEvent.click(screen.getByRole("button", { name: "Gửi" }));
    await waitFor(() => expect(onSubmitted).toHaveBeenCalled());
    expect(bodyOf(REFUND_PATH)).toEqual({
      method: "BANK_TRANSFER",
      bankBin: "970436",
      accountNumber: "01234567891",
      accountName: "NGUYEN THI DAO",
      otpCode: "654321",
    });
    expect(onSubmitted.mock.calls[0][0]).toContain("VCB ****7891");
    expect(apiRequest.mock.calls.filter(([p]) => p === OTP_PATH)).toHaveLength(
      2,
    );
  });

  it("chuyển khoản: gửi mã quá nhiều lần thì báo rõ", async () => {
    apiRequest.mockImplementation(async (path: string) => {
      if (path === "/api/v1/refund-banks") return BANKS;
      throw new ApiError(429, { errorCode: "RATE_LIMIT_EXCEEDED" });
    });
    renderDialog();
    await userEvent.click(
      screen.getByRole("button", { name: /Nhận bằng chuyển khoản/ }),
    );
    await screen.findByRole("option", { name: /VCB/ });
    await userEvent.selectOptions(screen.getByLabelText("Ngân hàng"), "970436");
    await userEvent.type(screen.getByLabelText("Số tài khoản"), "0123456789");
    await userEvent.type(screen.getByLabelText("Tên chủ tài khoản"), "AN");
    await userEvent.click(screen.getByRole("button", { name: "Xác minh" }));
    expect(
      await screen.findByText(/yêu cầu mã quá nhiều lần/),
    ).toBeInTheDocument();
  });

  it("chuyển khoản: chọn ảnh QR hợp lệ tự điền ngân hàng và số tài khoản, vẫn giữ bước xác minh", async () => {
    const { buildVietQrPayload } = await import("@/lib/payments/vietQrPayload");
    const payload = buildVietQrPayload({
      bankBin: "970436",
      accountNumber: "0123456789",
    });
    vi.doMock("@zxing/browser", () => ({
      BrowserQRCodeReader: class {
        decodeFromImageUrl = vi
          .fn()
          .mockResolvedValue({ getText: () => payload });
      },
    }));
    const createUrl = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:qr-test");
    const revokeUrl = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => undefined);

    try {
      apiRequest.mockImplementation(async (path: string) => {
        if (path === "/api/v1/refund-banks") return BANKS;
        return undefined;
      });
      renderDialog();
      await userEvent.click(
        screen.getByRole("button", { name: /Nhận bằng chuyển khoản/ }),
      );
      await screen.findByRole("option", { name: /VCB/ });

      const input = screen.getByLabelText("Chọn ảnh QR từ thư viện", {
        selector: "input",
      });
      const file = new File(["qr"], "my-qr.png", { type: "image/png" });
      await userEvent.upload(input, file);

      expect(
        await screen.findByText(/Đã điền ngân hàng và số tài khoản từ ảnh QR/),
      ).toBeInTheDocument();
      expect(
        (screen.getByLabelText("Ngân hàng") as HTMLSelectElement).value,
      ).toBe("970436");
      expect(
        (screen.getByLabelText("Số tài khoản") as HTMLInputElement).value,
      ).toBe("0123456789");
      expect(
        screen.getByRole("button", { name: "Xác minh" }),
      ).toBeInTheDocument();
    } finally {
      createUrl.mockRestore();
      revokeUrl.mockRestore();
      vi.doUnmock("@zxing/browser");
    }
  });
});

describe("PatientRefundReceiptPrompt", () => {
  it("gửi phản hồi chưa nhận được rồi tải lại", async () => {
    apiRequest.mockResolvedValue(undefined);
    const onResponded = vi.fn();
    render(
      <PatientRefundReceiptPrompt
        appointmentId="apt-1"
        method="BANK_TRANSFER"
        onResponded={onResponded}
      />,
    );
    expect(screen.getByText(/trong tài khoản chưa/)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Chưa nhận được" }),
    );
    await waitFor(() => expect(onResponded).toHaveBeenCalled());
    expect(bodyOf("/api/v1/appointments/apt-1/refund-receipt")).toEqual({
      received: false,
    });
  });

  it("hỏi bệnh nhân đã nhận tiền tại quầy chưa khi hoàn tại phòng khám", async () => {
    apiRequest.mockResolvedValue(undefined);
    const onResponded = vi.fn();
    render(
      <PatientRefundReceiptPrompt
        appointmentId="apt-1"
        method="COUNTER"
        onResponded={onResponded}
      />,
    );
    expect(
      screen.getByText("Bạn đã nhận được tiền hoàn tại phòng khám chưa?"),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Đã nhận được tiền" }),
    );
    await waitFor(() => expect(onResponded).toHaveBeenCalled());
    expect(bodyOf("/api/v1/appointments/apt-1/refund-receipt")).toEqual({
      received: true,
    });
  });
});
