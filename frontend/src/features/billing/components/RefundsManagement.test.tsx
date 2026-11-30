import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { RefundsManagement } from "./RefundsManagement";
const { request, success } = vi.hoisted(() => ({
  request: vi.fn(),
  success: vi.fn(),
}));
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));
vi.mock("@/lib/messages/notify", () => ({
  notifySuccess: success,
  notifyError: vi.fn(),
}));
it("admin xác nhận khoản đã hoàn ngoài hệ thống", async () => {
  const item = {
    itemId: "x1",
    invoiceId: "i1",
    invoiceNumber: "INV-1",
    patientId: "p1",
    patientName: "Nguyễn An",
    description: "Phí khám",
    amount: 50000,
    status: "REFUND_PENDING",
    reason: "Bác sĩ nghỉ",
    refundedAt: null,
    refundedByAccountId: null,
    requestedAt: null,
    requestedByAccountId: null,
    requestNote: null,
    refundNote: null,
  };
  request.mockImplementation(async (path: string) =>
    path.includes("refund-confirmation")
      ? item
      : { items: [item], page: 0, size: 20, totalItems: 1, totalPages: 1 },
  );
  render(<RefundsManagement />);
  await screen.findByText("Nguyễn An");
  await userEvent.click(
    within(screen.getByRole("row", { name: /Nguyễn An/ })).getByRole("button", {
      name: "Đã hoàn tiền",
    }),
  );
  const dialog = screen.getByRole("dialog");
  await userEvent.type(
    within(dialog).getByLabelText("Ghi chú (tùy chọn)"),
    "Tiền mặt",
  );
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Đã hoàn tiền" }),
  );
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/api/v1/invoice-items/x1/refund-confirmation",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ note: "Tiền mặt" }),
      }),
    ),
  );
  expect(success).toHaveBeenCalledWith("MSG-96", {
    amount: formatCurrencyVnd(50000),
    patientName: "Nguyễn An",
  });
});

const owed = {
  itemId: "x2",
  invoiceId: "i2",
  invoiceNumber: "INV-2",
  patientId: "p2",
  patientName: "Trần Bình",
  description: "Chụp X-quang",
  amount: 150000,
  status: "REFUND_PENDING",
  reason: "Bệnh nhân từ chối",
  refundedAt: null,
  refundedByAccountId: null,
  requestedAt: null,
  requestedByAccountId: null,
  requestNote: null,
  refundNote: null,
};
const asked = {
  ...owed,
  requestedAt: "2026-11-30T03:00:00Z",
  requestedByAccountId: "r1",
  requestNote: "Bệnh nhân đang chờ ở quầy",
};

function serve(item: Record<string, unknown>) {
  request.mockReset();
  success.mockReset();
  request.mockImplementation(async (path: string) =>
    path.includes("/refund-")
      ? item
      : { items: [item], page: 0, size: 20, totalItems: 1, totalPages: 1 },
  );
}

it("lễ tân chỉ gửi yêu cầu cho admin, không có nút xác nhận hoàn tiền", async () => {
  serve(owed);
  render(<RefundsManagement role="reception" />);
  await screen.findByText("Trần Bình");
  const row = screen.getByRole("row", { name: /Trần Bình/ });
  expect(
    within(row).queryByRole("button", { name: "Đã hoàn tiền" }),
  ).toBeNull();
  await userEvent.click(
    within(row).getByRole("button", { name: "Gửi yêu cầu hoàn tiền" }),
  );
  const dialog = screen.getByRole("dialog");
  await userEvent.type(
    within(dialog).getByLabelText("Ghi chú cho admin (tùy chọn)"),
    "Đang chờ ở quầy",
  );
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Gửi yêu cầu" }),
  );
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/api/v1/invoice-items/x2/refund-request",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ note: "Đang chờ ở quầy" }),
      }),
    ),
  );
  expect(success).toHaveBeenCalledWith(
    "Đã gửi yêu cầu hoàn tiền cho admin duyệt.",
  );
});

it("khoản đã gửi yêu cầu hiện trạng thái chờ duyệt, lễ tân không gửi lại được", async () => {
  serve(asked);
  render(<RefundsManagement role="reception" />);
  const row = await screen.findByRole("row", { name: /Trần Bình/ });
  expect(within(row).getByText("Đã gửi, chờ admin duyệt")).toBeInTheDocument();
  expect(
    within(row).queryByRole("button", { name: "Gửi yêu cầu hoàn tiền" }),
  ).toBeNull();
});

it("admin từ chối yêu cầu phải nhập lý do", async () => {
  serve(asked);
  render(<RefundsManagement />);
  const row = await screen.findByRole("row", { name: /Trần Bình/ });
  expect(
    within(row).getByText(/Bệnh nhân đang chờ ở quầy/),
  ).toBeInTheDocument();
  await userEvent.click(within(row).getByRole("button", { name: "Từ chối" }));
  const dialog = screen.getByRole("dialog");
  const submit = within(dialog).getByRole("button", { name: "Từ chối" });
  expect(submit).toBeDisabled();
  await userEvent.type(
    within(dialog).getByLabelText("Lý do từ chối"),
    "Không do lỗi phòng khám",
  );
  await userEvent.click(submit);
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/api/v1/invoice-items/x2/refund-rejection",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ reason: "Không do lỗi phòng khám" }),
      }),
    ),
  );
});

it("khoản chưa có yêu cầu thì admin không thấy nút Từ chối", async () => {
  serve(owed);
  render(<RefundsManagement />);
  const row = await screen.findByRole("row", { name: /Trần Bình/ });
  expect(within(row).queryByRole("button", { name: "Từ chối" })).toBeNull();
  expect(
    within(row).getByRole("button", { name: "Đã hoàn tiền" }),
  ).toBeInTheDocument();
});

it("tab Đã hoàn tiền hiện ghi chú admin nhập khi xác nhận", async () => {
  serve({
    ...asked,
    status: "REFUNDED",
    refundedAt: "2026-11-30T05:00:00Z",
    refundedByAccountId: "a1",
    refundNote: "Chuyển khoản tại quầy",
  });
  render(<RefundsManagement />);
  await userEvent.click(
    await screen.findByRole("button", { name: "Đã hoàn tiền", pressed: false }),
  );
  const row = await screen.findByRole("row", { name: /Trần Bình/ });
  expect(
    within(row).getByText("Ghi chú hoàn tiền: Chuyển khoản tại quầy"),
  ).toBeInTheDocument();
});
