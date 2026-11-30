import { render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import ReceptionRefundsPage from "./page";

const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));

const refund = {
  itemId: "x1",
  invoiceId: "i1",
  invoiceNumber: "INV-1",
  patientId: "p1",
  patientName: "Nguyễn An",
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

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({
    items: [refund],
    page: 0,
    size: 20,
    totalItems: 1,
    totalPages: 1,
  });
});

it("lễ tân mở màn Chờ hoàn tiền và thấy khoản đang chờ hoàn", async () => {
  render(<ReceptionRefundsPage />);

  expect(
    await screen.findByRole("heading", { name: "Chờ hoàn tiền" }),
  ).toBeInTheDocument();
  expect(await screen.findByText("Nguyễn An")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Gửi yêu cầu hoàn tiền" }),
  ).toBeInTheDocument();
  const row = screen.getByRole("row", { name: /Nguyễn An/ });
  expect(
    within(row).queryByRole("button", { name: "Đã hoàn tiền" }),
  ).toBeNull();
  expect(request).toHaveBeenCalledWith(
    expect.stringMatching(/^\/api\/v1\/admin\/refunds\?status=PENDING/),
    expect.anything(),
  );
});
