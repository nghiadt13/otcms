import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { formatAppMessage } from "@/lib/messages/appMessages";
const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));
beforeEach(() => request.mockReset());
import { PaymentHistoryManagement } from "./PaymentHistoryManagement";
const payment = {
  id: "p1",
  invoiceId: "i1",
  patientId: "patient1",
  invoiceNumber: "INV-1",
  sourceType: "APPOINTMENT",
  amount: 50000,
  currency: "VND",
  channel: "COUNTER",
  confirmedAt: "2026-11-17T08:00:00Z",
};
it("hiển thị giao dịch từ API", async () => {
  request.mockResolvedValue({
    items: [payment],
    page: 0,
    size: 20,
    totalItems: 1,
    totalPages: 1,
  });
  render(<PaymentHistoryManagement />);
  expect(await screen.findByText("INV-1")).toBeInTheDocument();
  expect(screen.getByText("Tiền mặt tại quầy")).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "Phí khám" })).toBeInTheDocument();
  expect(request.mock.calls[0][0]).toContain("/api/v1/payments");
});
it("lọc loại hóa đơn và gửi bộ lọc đến API", async () => {
  request.mockResolvedValue({
    items: [payment],
    page: 0,
    size: 20,
    totalItems: 1,
    totalPages: 1,
  });
  render(<PaymentHistoryManagement />);
  await screen.findByText("INV-1");
  expect(
    screen.queryByRole("option", { name: "Phí lượt khám" }),
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Loại hóa đơn"), {
    target: { value: "EXAM_FEE" },
  });
  await waitFor(() =>
    expect(request.mock.calls.at(-1)?.[0]).toContain("sourceType=EXAM_FEE"),
  );
  fireEvent.change(screen.getByLabelText("Loại hóa đơn"), {
    target: { value: "CLINICAL_ROUND" },
  });
  await waitFor(() =>
    expect(request.mock.calls.at(-1)?.[0]).toContain(
      "sourceType=CLINICAL_ROUND",
    ),
  );
  fireEvent.change(screen.getByLabelText("Loại hóa đơn"), {
    target: { value: "" },
  });
  await waitFor(() =>
    expect(request.mock.calls.at(-1)?.[0]).not.toContain("sourceType="),
  );
});
it("chặn khoảng ngày sai", async () => {
  request.mockResolvedValue({
    items: [],
    page: 0,
    size: 20,
    totalItems: 0,
    totalPages: 0,
  });
  render(<PaymentHistoryManagement />);
  await screen.findByText("Chưa có giao dịch nào trong khoảng ngày này.");
  const count = request.mock.calls.length;
  fireEvent.change(screen.getByLabelText("Từ ngày"), {
    target: { value: "2099-01-01" },
  });
  expect(screen.getByRole("alert")).toHaveTextContent(
    formatAppMessage("MSG-54"),
  );
  await waitFor(() => expect(request).toHaveBeenCalledTimes(count));
});
it("tab Hoàn tiền liệt kê khoản đã hoàn và lọc theo cách nhận", async () => {
  const refunded = {
    itemId: "x1",
    invoiceId: "i1",
    invoiceNumber: "INV-9",
    patientId: "p1",
    patientName: "Lê Chi",
    description: "Phí khám",
    amount: 150000,
    status: "REFUNDED",
    reason: null,
    refundedAt: "2026-11-30T05:00:00Z",
    refundedByAccountId: "a1",
    requestedAt: null,
    requestedByAccountId: null,
    requestNote: null,
    refundNote: null,
    method: "BANK_TRANSFER",
    pickupDate: null,
    bankBin: "970436",
    bankShortName: "VCB",
    bankAccountNumber: "0123456789",
    bankAccountName: "LE CHI",
    receiptStatus: "RECEIVED",
    receiptAt: "2026-11-30T08:00:00Z",
  };
  request.mockImplementation(async (path?: string) => ({
    items: path?.includes("/admin/refunds") ? [refunded] : [payment],
    page: 0,
    size: 20,
    totalItems: 1,
    totalPages: 1,
  }));
  render(<PaymentHistoryManagement />);
  await screen.findByText("INV-1");
  fireEvent.click(screen.getByRole("tab", { name: "Hoàn tiền" }));
  const row = await screen.findByRole("row", { name: /INV-9/ });
  expect(within(row).getByText("Nhận bằng chuyển khoản")).toBeInTheDocument();
  expect(within(row).getByText("Đã nhận")).toBeInTheDocument();
  expect(request.mock.calls.at(-1)?.[0]).toContain("status=REFUNDED");
  fireEvent.change(screen.getByLabelText("Cách nhận tiền"), {
    target: { value: "COUNTER" },
  });
  await waitFor(() =>
    expect(request.mock.calls.at(-1)?.[0]).toContain("method=COUNTER"),
  );
});
