import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/apiError";
import type { BillingInvoice } from "@/lib/api/billingApi";
import { CounterPaymentForm } from "./CounterPaymentForm";
import { ReceptionProvider } from "./ReceptionProvider";
const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));
const invoice: BillingInvoice = {
  id: "i1",
  invoiceNumber: "INV-1",
  appointmentId: "a1",
  visitId: null,
  status: "OPEN",
  totalAmount: 100,
  paidAmount: 0,
  outstandingBalance: 100,
  issuedAt: "2026-11-17",
  items: [
    {
      id: "x1",
      lineNumber: 1,
      serviceId: null,
      description: "Phí khám",
      quantity: 1,
      unitPrice: 100,
      lineTotal: 100,
      status: "PENDING",
    },
  ],
};
beforeEach(() => {
  request.mockReset();
  sessionStorage.clear();
});
it("thu tiền mặt theo khoản đã chọn", async () => {
  request.mockResolvedValue({ id: "pay1" });
  const paid = vi.fn();
  render(
    <ReceptionProvider>
      <CounterPaymentForm
        invoice={invoice}
        title="Thu tiền"
        description="Thu tại quầy"
        onClose={vi.fn()}
        onPaid={paid}
      />
    </ReceptionProvider>,
  );
  await userEvent.click(screen.getByRole("checkbox", { name: /Đã nhận tiền/ }));
  await userEvent.click(
    screen.getByRole("button", { name: "Xác nhận thu tiền" }),
  );
  await waitFor(() => expect(paid).toHaveBeenCalledWith("pay1"));
  expect(request).toHaveBeenCalledWith(
    "/api/v1/invoices/i1/counter-payments",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ itemIds: ["x1"], method: "CASH" }),
      headers: expect.objectContaining({
        "Idempotency-Key": expect.any(String),
      }),
    }),
  );
});
it("tạo mã QR theo khoản đã chọn", async () => {
  request.mockResolvedValue({
    id: "pay1",
    status: "PENDING",
    amount: 100,
    qrCode: null,
    expiresAt: null,
  });
  render(
    <ReceptionProvider>
      <CounterPaymentForm
        invoice={invoice}
        title="Thu tiền"
        description="Thu tại quầy"
        onClose={vi.fn()}
        onPaid={vi.fn()}
      />
    </ReceptionProvider>,
  );
  await userEvent.selectOptions(
    screen.getByLabelText("Phương thức thanh toán"),
    "COUNTER_QR",
  );
  await userEvent.click(screen.getByRole("button", { name: "Tạo mã QR" }));
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/api/v1/invoices/i1/payment-attempts",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ itemIds: ["x1"], channel: "COUNTER_QR" }),
        headers: expect.objectContaining({
          "Idempotency-Key": expect.any(String),
        }),
      }),
    ),
  );
});

it("explains when PayOS cannot create a counter QR", async () => {
  request.mockRejectedValue(
    new ApiError(503, { errorCode: "GATEWAY_UNAVAILABLE" }),
  );
  render(
    <ReceptionProvider>
      <CounterPaymentForm
        invoice={invoice}
        title="Thu tiền"
        description="Thu tại quầy"
        onClose={vi.fn()}
        onPaid={vi.fn()}
      />
    </ReceptionProvider>,
  );
  await userEvent.selectOptions(
    screen.getByLabelText("Phương thức thanh toán"),
    "COUNTER_QR",
  );
  await userEvent.click(screen.getByRole("button", { name: "Tạo mã QR" }));
  expect(
    await screen.findByText(/Hiện không tạo được mã QR PayOS/),
  ).toBeInTheDocument();
});

it("quay lại tiền mặt sau khi backend xác nhận đã đóng QR", async () => {
  request.mockResolvedValue({
    id: "qr-1",
    status: "CANCELLED",
    amount: 100,
  });
  render(
    <ReceptionProvider>
      <CounterPaymentForm
        invoice={invoice}
        title="Thu tiền"
        description="Thu tại quầy"
        initialQrAttempt={
          {
            id: "qr-1",
            status: "PENDING",
            amount: 100,
            qrCode: null,
            expiresAt: null,
          } as import("@/lib/api/billingApi").PayOsPaymentAttempt
        }
        onClose={vi.fn()}
        onPaid={vi.fn()}
      />
    </ReceptionProvider>,
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Quay lại phương thức thanh toán" }),
  );
  expect(request).toHaveBeenCalledWith(
    "/api/v1/payment-attempts/qr-1/counter-qr-cancellation",
    expect.objectContaining({ method: "POST" }),
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Phương thức thanh toán")).toHaveValue("CASH"),
  );
  expect(
    screen.getByRole("button", { name: "Xác nhận thu tiền" }),
  ).toBeDisabled();
});
it("khoản đang chờ PayOS của bệnh nhân: chỉ kiểm tra một lần, không gọi API lặp liên tục", async () => {
  const pendingItems = () =>
    invoice.items.map((item) => ({
      ...item,
      status: "PAYMENT_PENDING" as const,
    }));
  // Mỗi lần tải lại hóa đơn là một object mới, như backend thật trả về.
  request.mockImplementation((url: string) =>
    Promise.resolve(
      url.endsWith("/active-payment-attempt")
        ? { id: "att1", channel: "ONLINE", status: "PENDING", amount: 100 }
        : { ...invoice, items: pendingItems() },
    ),
  );
  render(
    <ReceptionProvider>
      <CounterPaymentForm
        invoice={{ ...invoice, items: pendingItems() }}
        title="Thu tiền"
        description="Thu tại quầy"
        onClose={vi.fn()}
        onPaid={vi.fn()}
      />
    </ReceptionProvider>,
  );
  expect(
    await screen.findByText(/giao dịch thanh toán trực tuyến qua PayOS/),
  ).toBeInTheDocument();
  await new Promise((resolve) => setTimeout(resolve, 50));
  const attemptCalls = request.mock.calls.filter(([url]) =>
    String(url).endsWith("/active-payment-attempt"),
  );
  expect(attemptCalls).toHaveLength(1);

  await userEvent.click(
    screen.getByRole("button", { name: "Làm mới trạng thái" }),
  );
  await screen.findByText(/giao dịch thanh toán trực tuyến qua PayOS/);
  expect(
    request.mock.calls.filter(([url]) =>
      String(url).endsWith("/active-payment-attempt"),
    ),
  ).toHaveLength(2);
});
function renderWithPatientCheckout(cancelResult: { status: string }) {
  const pendingItems = invoice.items.map((item) => ({
    ...item,
    status: "PAYMENT_PENDING" as const,
  }));
  request.mockImplementation((url: string) =>
    Promise.resolve(
      url.endsWith("/online-cancellation")
        ? { id: "att1", channel: "ONLINE", amount: 100, ...cancelResult }
        : url.endsWith("/active-payment-attempt")
          ? { id: "att1", channel: "ONLINE", status: "PENDING", amount: 100 }
          : { ...invoice, items: pendingItems },
    ),
  );
  const paid = vi.fn();
  render(
    <ReceptionProvider>
      <CounterPaymentForm
        invoice={{ ...invoice, items: pendingItems }}
        title="Thu tiền"
        description="Thu tại quầy"
        onClose={vi.fn()}
        onPaid={paid}
      />
    </ReceptionProvider>,
  );
  return { paid };
}
it("lễ tân hủy giao dịch PayOS trực tuyến của bệnh nhân rồi thu tiền mặt tại quầy", async () => {
  renderWithPatientCheckout({ status: "CANCELLED" });
  await userEvent.click(
    await screen.findByRole("button", {
      name: "Hủy giao dịch trực tuyến để thu tại quầy",
    }),
  );
  expect(request).toHaveBeenCalledWith(
    "/api/v1/payment-attempts/att1/online-cancellation",
    { method: "POST" },
  );
  expect(
    await screen.findByRole("checkbox", { name: /Đã nhận tiền/ }),
  ).toBeInTheDocument();
  expect(
    screen.queryByText(/giao dịch thanh toán trực tuyến qua PayOS/),
  ).not.toBeInTheDocument();
});
it("bệnh nhân đã trả trên PayOS lúc lễ tân hủy: ghi nhận đã thu, không thu thêm", async () => {
  const { paid } = renderWithPatientCheckout({ status: "CONFIRMED" });
  await userEvent.click(
    await screen.findByRole("button", {
      name: "Hủy giao dịch trực tuyến để thu tại quầy",
    }),
  );
  await waitFor(() => expect(paid).toHaveBeenCalledWith("att1"));
});
