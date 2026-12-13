import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { UnpaidInvoicesSection } from "./UnpaidInvoicesSection";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));
beforeEach(() => request.mockReset());

function invoice(overrides: Record<string, unknown>) {
  return {
    id: "i1",
    invoiceNumber: "INV-1",
    appointmentId: null,
    visitId: "v1",
    status: "OPEN",
    totalAmount: 150000,
    paidAmount: 0,
    outstandingBalance: 150000,
    issuedAt: "2026-12-10T08:00:00Z",
    items: [],
    ...overrides,
  };
}

it("hiện hóa đơn còn phải trả kèm nút thanh toán, bỏ qua hóa đơn đã trả hoặc đã hủy", async () => {
  request.mockResolvedValue({
    page: 0,
    size: 20,
    hasMore: false,
    items: [
      invoice({}),
      invoice({
        id: "i2",
        invoiceNumber: "INV-2",
        status: "PAID",
        outstandingBalance: 0,
      }),
      invoice({ id: "i3", invoiceNumber: "INV-3", status: "VOID" }),
    ],
  });
  render(<UnpaidInvoicesSection />);
  expect(
    await screen.findByRole("heading", { name: "Cần thanh toán" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Thanh toán" })).toHaveAttribute(
    "href",
    "/portal/payments/invoice/i1",
  );
  expect(screen.queryByText(/INV-2/)).not.toBeInTheDocument();
  expect(screen.queryByText(/INV-3/)).not.toBeInTheDocument();
});

it("không hiện gì khi không có hóa đơn nào còn phải trả", async () => {
  request.mockResolvedValue({ page: 0, size: 20, hasMore: false, items: [] });
  const { container } = render(<UnpaidInvoicesSection />);
  await vi.waitFor(() => expect(request).toHaveBeenCalled());
  await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
});

it("hiện thông báo lỗi và nút Thử lại khi tải thất bại", async () => {
  const user = userEvent.setup();
  request.mockRejectedValueOnce(new Error("network"));
  request.mockResolvedValueOnce({
    page: 0,
    size: 20,
    hasMore: false,
    items: [invoice({})],
  });
  render(<UnpaidInvoicesSection />);
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(
    await screen.findByRole("link", { name: "Thanh toán" }),
  ).toBeInTheDocument();
});
