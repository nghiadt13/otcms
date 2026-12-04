import { beforeEach, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReceptionProvider } from "./ReceptionProvider";
import { ClinicalRoundOrdersScreen } from "./ClinicalRoundOrdersScreen";
const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));
let paid = 0;
let dispatched = false;
let roomOptions: Record<
  string,
  { roomId: string; roomCode: string; displayLabel: string }[]
>;
const roomA = {
  roomId: "room-a",
  roomCode: "CDHA-01",
  displayLabel: "Phòng X-quang",
};
const roomB = {
  roomId: "room-b",
  roomCode: "CDHA-02",
  displayLabel: "Phòng MRI",
};
const paymentItems = () => ({
  visitId: "visit",
  payable: true,
  blockedReason: null,
  resumableAttempt: null,
  resumableItemIds: [],
  items: [
    {
      itemId: "xray",
      serviceOrderId: "o1",
      serviceName: "X-quang",
      serviceType: "IMAGING",
      roundNumber: 2,
      quantity: 1,
      unitPrice: 150000,
      lineTotal: 150000,
      status: paid >= 150000 ? "PAID" : "PENDING",
    },
    {
      itemId: "mri",
      serviceOrderId: "o2",
      serviceName: "MRI",
      serviceType: "IMAGING",
      roundNumber: 2,
      quantity: 1,
      unitPrice: 350000,
      lineTotal: 350000,
      status: paid >= 500000 ? "PAID" : "PENDING",
    },
  ],
});
beforeEach(() => {
  request.mockReset();
  sessionStorage.clear();
  paid = 0;
  dispatched = false;
  roomOptions = { o1: [roomA], o2: [roomB] };
  request.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path.startsWith("/api/v1/reception/clinical-ordering-rounds?"))
      return {
        hasMore: false,
        items: [
          {
            roundId: "round",
            visitId: "visit",
            patientProfileId: "patient",
            patientName: "Patient A",
            roundNumber: 2,
            orderedAt: "2026-11-06T10:00:00Z",
            orders: [
              {
                orderId: "o1",
                orderCode: "CD1",
                serviceName: "X-quang",
                priceSnapshot: 150000,
              },
              {
                orderId: "o2",
                orderCode: "CD2",
                serviceName: "MRI",
                priceSnapshot: 350000,
              },
            ].map((order) => ({
              ...order,
              serviceType: "IMAGING",
              orderStatus: "ORDERED",
              paymentStatus: paid === 500000 ? "PAID" : "PENDING_PAYMENT",
              diagnostic: dispatched
                ? {
                    requestId: order.orderId + "r",
                    status: "PENDING",
                    ...(order.orderId === "o1" ? roomA : roomB),
                  }
                : null,
            })),
          },
        ],
      };
    if (
      path.startsWith(
        "/api/v1/reception/clinical-service-orders/eligible-imaging-rooms?",
      )
    )
      return {
        items: Object.entries(roomOptions).map(([serviceOrderId, items]) => ({
          serviceOrderId,
          items,
        })),
      };
    if (path === "/api/v1/visits/visit/clinical-order-payment-items")
      return paymentItems();
    if (path === "/api/v1/visits/visit/clinical-order-counter-payments") {
      const body = JSON.parse(String(init?.body));
      expect(body.method).toBe("CASH");
      paid = body.itemIds.includes("mri") ? 500000 : 0;
      return { id: "payment" };
    }
    if (path === "/api/v1/payments/payment/receipt")
      return {
        id: "payment",
        receiptNumber: "RC-1",
        invoiceId: "visit",
        invoiceNumber: "Lượt khám visit",
        invoiceNumbers: [],
        patientProfileId: "patient",
        patientName: "Patient A",
        amount: 500000,
        currency: "VND",
        method: "CASH",
        channel: "COUNTER",
        confirmedAt: "2026-11-06T10:00:00Z",
        receivedByName: null,
        providerTransactionReference: null,
        items: [],
      };
    if (path.endsWith("/imaging-dispatch")) {
      dispatched = true;
      return { diagnosticRequestIds: ["o1r", "o2r"] };
    }
    throw new Error("Unexpected API: " + path);
  });
});
function mount() {
  return render(
    <ReceptionProvider>
      <ClinicalRoundOrdersScreen />
    </ReceptionProvider>,
  );
}
it("loads rounds and disables dispatch until full canonical payment, then dispatch persists on reload", async () => {
  const view = mount();
  await screen.findByRole("heading", { level: 2, name: "Patient A" });
  expect(screen.getAllByText("Chờ thanh toán").length).toBeGreaterThan(0);
  expect(
    screen.queryByRole("button", { name: "Gửi tất cả chỉ định (2)" }),
  ).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Thu tiền" }));
  const dialog = await screen.findByRole("dialog", {
    name: "Thanh toán tổng chỉ định",
  });
  expect(request).toHaveBeenCalledWith(
    "/api/v1/visits/visit/clinical-order-payment-items",
    { signal: undefined },
  );
  expect(
    within(dialog).getByRole("checkbox", { name: /X-quang/ }),
  ).toBeChecked();
  expect(within(dialog).getByRole("checkbox", { name: /MRI/ })).toBeChecked();
  await userEvent.click(
    within(dialog).getByRole("checkbox", { name: /Đã nhận tiền/ }),
  );
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Xác nhận thu tiền" }),
  );
  expect(request).toHaveBeenCalledWith(
    "/api/v1/visits/visit/clinical-order-counter-payments",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ itemIds: ["xray", "mri"], method: "CASH" }),
    }),
  );
  const receipt = await screen.findByRole("dialog", {
    name: "Biên lai thu tiền",
  });
  expect(within(receipt).getByText("RC-1")).toBeInTheDocument();
  await userEvent.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Gửi tất cả chỉ định (2)" }),
    ).toBeEnabled(),
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Gửi tất cả chỉ định (2)" }),
  );
  const confirmation = await screen.findByRole("dialog", {
    name: "Xác nhận điều phối cận lâm sàng",
  });
  await userEvent.click(
    within(confirmation).getByRole("button", {
      name: "Xác nhận gửi 2 chỉ định",
    }),
  );
  expect(await screen.findAllByText("Đã điều phối")).not.toHaveLength(0);
  expect(request).toHaveBeenCalledWith(
    "/api/v1/reception/clinical-ordering-rounds/round/imaging-dispatch",
    {
      method: "POST",
      body: JSON.stringify({
        assignments: [
          { serviceOrderId: "o1", roomId: "room-a" },
          { serviceOrderId: "o2", roomId: "room-b" },
        ],
      }),
    },
  );
  view.unmount();
  mount();
  expect(await screen.findAllByText("Đã điều phối")).not.toHaveLength(0);
  expect(
    screen.queryByRole("button", { name: "Gửi tất cả chỉ định (2)" }),
  ).not.toBeInTheDocument();
});
it("shows queue errors with retry instead of inventing empty data", async () => {
  request.mockRejectedValueOnce(new Error("unavailable"));
  mount();
  await screen.findByRole("alert");
  await userEvent.click(screen.getByRole("button", { name: "Tải lại" }));
  await screen.findByRole("heading", { level: 2, name: "Patient A" });
});

it("preselects a single room per order and persists assigned room labels after dispatch", async () => {
  paid = 500000;
  mount();
  const xray = await screen.findByRole("combobox", {
    name: "Phòng thực hiện · X-quang",
  });
  expect(xray).toHaveValue("room-a");
  expect(
    screen.getByRole("combobox", { name: "Phòng thực hiện · MRI" }),
  ).toHaveValue("room-b");
  await userEvent.click(
    screen.getByRole("button", { name: "Gửi tất cả chỉ định (2)" }),
  );
  const confirmation = await screen.findByRole("dialog", {
    name: "Xác nhận điều phối cận lâm sàng",
  });
  await userEvent.click(
    within(confirmation).getByRole("button", {
      name: "Xác nhận gửi 2 chỉ định",
    }),
  );
  await screen.findByText("Phòng: Phòng X-quang");
  expect(screen.getByText("Phòng: Phòng MRI")).toBeInTheDocument();
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
});
it("requires explicit selection with multiple eligible rooms", async () => {
  paid = 500000;
  roomOptions.o1 = [roomA, roomB];
  roomOptions.o2 = [roomA, roomB];
  mount();
  const select = await screen.findByRole("combobox", {
    name: "Phòng chẩn đoán hình ảnh cho tất cả chỉ định",
  });
  expect(select).toHaveValue("");
  expect(
    screen.getByRole("button", { name: "Gửi tất cả chỉ định (2)" }),
  ).toBeDisabled();
  await userEvent.selectOptions(select, "room-b");
  expect(
    screen.getByRole("button", { name: "Gửi tất cả chỉ định (2)" }),
  ).toBeEnabled();
});
it("blocks dispatch when one paid order has no eligible room or Technician", async () => {
  paid = 500000;
  roomOptions.o1 = [];
  mount();
  await screen.findByText("Không có phòng phù hợp để điều phối.");
  expect(
    screen.getByRole("button", { name: "Gửi tất cả chỉ định (2)" }),
  ).toBeDisabled();
  expect(
    request.mock.calls.some(([path]) =>
      String(path).endsWith("/imaging-dispatch"),
    ),
  ).toBe(false);
});
it("fails closed when the room-options endpoint fails", async () => {
  paid = 500000;
  const handler = request.getMockImplementation()!;
  request.mockImplementation((path: string, init?: RequestInit) => {
    if (path.includes("eligible-imaging-rooms"))
      return Promise.reject(new Error("rooms unavailable"));
    return handler(path, init);
  });
  mount();
  await screen.findByRole("alert");
  expect(
    screen.queryByRole("button", { name: "Gửi tất cả chỉ định (2)" }),
  ).not.toBeInTheDocument();
});
