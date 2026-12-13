import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { todayIsoDate } from "@/lib/format/formatDate";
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

const bankTransfer = {
  ...owed,
  itemId: "x3",
  invoiceNumber: "INV-3",
  patientName: "Lê Chi",
  method: "BANK_TRANSFER",
  pickupDate: null,
  bankBin: "970436",
  bankShortName: "VCB",
  bankAccountNumber: "0123456789",
  bankAccountName: "LE CHI",
  receiptStatus: null,
  receiptAt: null,
};

it("lọc theo cách nhận gửi tham số method và hiện badge cách nhận", async () => {
  serve(bankTransfer);
  render(<RefundsManagement />);
  const row = await screen.findByRole("row", { name: /Lê Chi/ });
  expect(within(row).getByText("Nhận bằng chuyển khoản")).toBeInTheDocument();
  expect(within(row).getByText("VCB · ****6789")).toBeInTheDocument();

  await userEvent.selectOptions(
    screen.getByLabelText("Cách nhận tiền"),
    "BANK_TRANSFER",
  );
  await waitFor(() =>
    expect(request).toHaveBeenLastCalledWith(
      "/api/v1/admin/refunds?status=PENDING&method=BANK_TRANSFER&page=0&size=20",
      expect.anything(),
    ),
  );
});

it("khoản nhận tại quầy hiện ngày hẹn nhận", async () => {
  serve({ ...owed, method: "COUNTER", pickupDate: "2026-12-16" });
  render(<RefundsManagement />);
  const row = await screen.findByRole("row", { name: /Trần Bình/ });
  expect(within(row).getByText("Nhận tại phòng khám")).toBeInTheDocument();
  expect(within(row).getByText("Hẹn nhận 16/12/2026")).toBeInTheDocument();
});

it("chuyển khoản: mở QR VietQR, bấm Đã chuyển khoản thì ghi nhận hoàn tiền", async () => {
  serve(bankTransfer);
  render(<RefundsManagement />);
  const row = await screen.findByRole("row", { name: /Lê Chi/ });
  await userEvent.click(
    within(row).getByRole("button", { name: "Đã hoàn tiền" }),
  );
  const dialog = screen.getByRole("dialog");
  const qr = within(dialog).getByRole("img", {
    name: "Mã VietQR chuyển khoản hoàn tiền",
  });
  const payload = qr.getAttribute("data-payload") ?? "";
  expect(payload).toContain("00069704360110" + "0123456789");
  expect(payload).toContain("5406150000");
  expect(payload).toContain("0814HOAN TIEN INV3");
  expect(within(dialog).getByText("LE CHI")).toBeInTheDocument();
  expect(
    within(dialog).getByRole("button", { name: "Sao chép số tài khoản" }),
  ).toBeInTheDocument();

  await userEvent.click(
    within(dialog).getByRole("button", { name: "Đã chuyển khoản" }),
  );
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/api/v1/invoice-items/x3/refund-confirmation",
      expect.objectContaining({ method: "POST" }),
    ),
  );
  expect(success).toHaveBeenCalledWith("MSG-96", {
    amount: formatCurrencyVnd(150000),
    patientName: "Lê Chi",
  });
});

it("lễ tân ghi Đã đưa tiền cho khoản nhận tại quầy, bắt buộc ghi cách xác minh", async () => {
  serve({ ...owed, method: "COUNTER", pickupDate: "2026-12-16" });
  render(<RefundsManagement role="reception" />);
  const row = await screen.findByRole("row", { name: /Trần Bình/ });
  expect(
    within(row).queryByRole("button", { name: "Gửi yêu cầu hoàn tiền" }),
  ).toBeNull();
  await userEvent.click(
    within(row).getByRole("button", { name: "Đã đưa tiền cho bệnh nhân" }),
  );
  const dialog = screen.getByRole("dialog");
  const submit = within(dialog).getByRole("button", { name: "Đã đưa tiền" });
  expect(submit).toBeDisabled();
  await userEvent.type(
    within(dialog).getByLabelText(/Cách xác minh người nhận/),
    "Đã đối chiếu CCCD",
  );
  await userEvent.click(submit);
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/api/v1/invoice-items/x2/counter-refund-handover",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ note: "Đã đối chiếu CCCD" }),
      }),
    ),
  );
  expect(success).toHaveBeenCalledWith("Đã ghi nhận hoàn tiền tại quầy.");
});

it("nút Hôm nay lọc các khoản hẹn nhận tiền trong ngày", async () => {
  serve({ ...owed, method: "COUNTER", pickupDate: todayIsoDate() });
  render(<RefundsManagement role="reception" />);
  await screen.findByRole("row", { name: /Trần Bình/ });
  await userEvent.click(screen.getByRole("button", { name: "Hôm nay" }));
  await waitFor(() =>
    expect(request).toHaveBeenLastCalledWith(
      `/api/v1/admin/refunds?status=PENDING&pickupDate=${todayIsoDate()}&page=0&size=20`,
      expect.anything(),
    ),
  );
  expect(screen.getByLabelText("Ngày hẹn nhận tiền")).toHaveValue(
    todayIsoDate(),
  );
});

it("tab Đã hoàn tiền hiện phản hồi chưa nhận được của bệnh nhân", async () => {
  serve({
    ...bankTransfer,
    status: "REFUNDED",
    refundedAt: "2026-11-30T05:00:00Z",
    receiptStatus: "NOT_RECEIVED",
    receiptAt: "2026-11-30T08:00:00Z",
  });
  render(<RefundsManagement />);
  await userEvent.click(
    await screen.findByRole("button", { name: "Đã hoàn tiền", pressed: false }),
  );
  const row = await screen.findByRole("row", { name: /Lê Chi/ });
  expect(within(row).getByText("Chưa nhận")).toBeInTheDocument();
});

const disputed = {
  ...bankTransfer,
  status: "REFUNDED",
  refundedAt: "2026-11-30T05:00:00Z",
  receiptStatus: "NOT_RECEIVED",
  receiptAt: "2026-11-30T08:00:00Z",
  disputeResolution: null,
  disputeResolvedAt: null,
  disputeNote: null,
};

async function openRefundedTab() {
  await userEvent.click(
    await screen.findByRole("button", { name: "Đã hoàn tiền", pressed: false }),
  );
  return screen.findByRole("row", { name: /Lê Chi/ });
}

it("báo chưa nhận chưa xử lý: admin thấy chờ xử lý và chuyển lại tiền kèm mã giao dịch", async () => {
  serve(disputed);
  render(<RefundsManagement />);
  const row = await openRefundedTab();
  expect(within(row).getByText("Chờ admin xử lý")).toBeInTheDocument();

  await userEvent.click(
    within(row).getByRole("button", { name: "Đã chuyển lại" }),
  );
  const dialog = screen.getByRole("dialog");
  const submit = within(dialog).getByRole("button", { name: "Đã chuyển lại" });
  expect(submit).toBeDisabled();
  await userEvent.type(
    within(dialog).getByLabelText(/Mã giao dịch chuyển lại/),
    "GD123",
  );
  await userEvent.click(submit);
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/api/v1/invoice-items/x3/refund-dispute-resolution",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ resolution: "RETRANSFERRED", note: "GD123" }),
      }),
    ),
  );
  expect(success).toHaveBeenCalledWith("Đã ghi nhận kết quả xử lý.");
});

it("admin ghi kết quả kiểm tra tiền đã gửi, ghi chú bắt buộc", async () => {
  serve(disputed);
  render(<RefundsManagement />);
  const row = await openRefundedTab();
  await userEvent.click(
    within(row).getByRole("button", { name: "Đã kiểm tra, tiền đã gửi" }),
  );
  const dialog = screen.getByRole("dialog");
  const submit = within(dialog).getByRole("button", {
    name: "Xác nhận đã gửi",
  });
  expect(submit).toBeDisabled();
  await userEvent.type(
    within(dialog).getByLabelText(/Kết quả kiểm tra/),
    "Sao kê đã ghi có",
  );
  await userEvent.click(submit);
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/api/v1/invoice-items/x3/refund-dispute-resolution",
      expect.objectContaining({
        body: JSON.stringify({
          resolution: "VERIFIED_SENT",
          note: "Sao kê đã ghi có",
        }),
      }),
    ),
  );
});

it("báo chưa nhận đã được xử lý hiện kết quả và không còn nút xử lý; lễ tân không có nút", async () => {
  serve({
    ...disputed,
    disputeResolution: "VERIFIED_SENT",
    disputeResolvedAt: "2026-12-01T03:00:00Z",
    disputeNote: "Sao kê đã ghi có",
  });
  const { unmount } = render(<RefundsManagement />);
  const row = await openRefundedTab();
  expect(
    within(row).getByText(/Đã kiểm tra: tiền đã gửi.*Sao kê đã ghi có/),
  ).toBeInTheDocument();
  expect(
    within(row).queryByRole("button", { name: "Đã chuyển lại" }),
  ).toBeNull();
  unmount();

  serve(disputed);
  render(<RefundsManagement role="reception" />);
  const receptionRow = await openRefundedTab();
  expect(
    within(receptionRow).queryByRole("button", { name: "Đã chuyển lại" }),
  ).toBeNull();
});

it("khoản nhận tại quầy bị báo chưa nhận chỉ có nút đã kiểm tra, không có chuyển lại", async () => {
  serve({
    ...disputed,
    method: "COUNTER",
    pickupDate: "2026-12-16",
    bankBin: null,
    bankShortName: null,
    bankAccountNumber: null,
    bankAccountName: null,
  });
  render(<RefundsManagement />);
  const row = await openRefundedTab();
  expect(
    within(row).getByRole("button", { name: "Đã kiểm tra, tiền đã gửi" }),
  ).toBeInTheDocument();
  expect(
    within(row).queryByRole("button", { name: "Đã chuyển lại" }),
  ).toBeNull();
});
