import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  claimNextReceptionAppointment: vi.fn(),
  claimReceptionAppointment: vi.fn(),
  getReceptionCounterClaimsState: vi.fn(),
  listClinicalOrderingRounds: vi.fn(),
  listReceptionAppointments: vi.fn(),
  listReceptionArrivals: vi.fn(),
  releaseReceptionAppointmentClaim: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("../api/receptionLiveApi", () => api);
vi.mock("./CheckInDialog", () => ({
  CheckInDialog: () => <div data-testid="checkin-dialog" />,
}));
vi.mock("./CounterPaymentForm", () => ({
  CounterPaymentForm: ({ title }: { title: string }) => (
    <div data-testid="cash-payment-form">{title}</div>
  ),
}));
vi.mock("./PaymentReceiptDialog", () => ({ PaymentReceiptDialog: () => null }));
vi.mock("./IntakeAppointmentDetail", () => ({
  IntakeAppointmentDetail: () => null,
}));
vi.mock("./ReceptionArrivalQr", () => ({ ReceptionArrivalQr: () => null }));
vi.mock("@/lib/api/billingApi", () => ({
  getClinicalVisitOrderPaymentItems: vi.fn().mockResolvedValue({
    visitId: "visit-cash-1",
    payable: true,
    blockedReason: null,
    resumableAttempt: null,
    resumableItemIds: [],
    items: [
      {
        itemId: "item-1",
        serviceOrderId: "order-1",
        serviceName: "Chụp X-quang khớp gối",
        serviceType: "IMAGING",
        roundNumber: 1,
        quantity: 1,
        unitPrice: 250000,
        lineTotal: 250000,
        status: "PENDING",
      },
    ],
  }),
}));

import { IntakeScreen } from "./IntakeScreen";

function makeAppointment(id: string, patientName: string, startTime: string) {
  return {
    id,
    patientProfileId: `patient-${id}`,
    patientCode: `BN-${id}`,
    patientName,
    serviceId: "svc-1",
    serviceName: "Khám chuyên khoa",
    servicePrice: 3000,
    doctorId: "doc-1",
    doctorDisplayName: "BS. Trần Minh Khang",
    status: "CONFIRMED",
    startTime,
    visitId: null,
    examFeePaid: false,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  api.listClinicalOrderingRounds.mockResolvedValue({ items: [] });
  api.getReceptionCounterClaimsState.mockResolvedValue({
    currentAccountId: "acc-1",
    assignedCounterLabel: "Quầy lễ tân 02",
    claims: [],
  });
  api.claimNextReceptionAppointment.mockResolvedValue({
    appointmentId: "appt-2045",
  });
});

it("sorts intake queue in FIFO order by startTime ASC and calls earliest appointment first", async () => {
  const user = userEvent.setup();
  api.listReceptionAppointments.mockResolvedValue({
    items: [
      makeAppointment("appt-2145", "Nguyễn Xuân Anh", "2028-12-07T14:45:00Z"),
      makeAppointment("appt-2115", "Nguyễn Hữu Vinh", "2028-12-07T14:15:00Z"),
      makeAppointment("appt-2045", "Nguyễn Xuân Long", "2028-12-07T13:45:00Z"),
    ],
  });
  api.listReceptionArrivals.mockResolvedValue({ items: [] });

  render(<IntakeScreen />);

  await screen.findByText("Nguyễn Xuân Long");
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows[0]).toHaveTextContent("Nguyễn Xuân Long");
  expect(rows[1]).toHaveTextContent("Nguyễn Hữu Vinh");
  expect(rows[2]).toHaveTextContent("Nguyễn Xuân Anh");

  await user.click(screen.getByRole("button", { name: /Gọi lượt tiếp theo/i }));
  await waitFor(() =>
    expect(api.claimNextReceptionAppointment).toHaveBeenCalledWith([
      "appt-2045",
      "appt-2115",
      "appt-2145",
    ]),
  );
});

it("prioritizes arrived patients in FIFO order by arrivedAt before non-arrived patients", async () => {
  const user = userEvent.setup();
  api.listReceptionAppointments.mockResolvedValue({
    items: [
      makeAppointment("appt-2145", "Nguyễn Xuân Anh", "2028-12-07T14:45:00Z"),
      makeAppointment("appt-2115", "Nguyễn Hữu Vinh", "2028-12-07T14:15:00Z"),
      makeAppointment("appt-2045", "Nguyễn Xuân Long", "2028-12-07T13:45:00Z"),
    ],
  });
  api.listReceptionArrivals.mockResolvedValue({
    items: [
      {
        appointmentId: "appt-2115",
        patientProfileId: "patient-appt-2115",
        source: "PATIENT_QR",
        arrivedAt: "2028-12-07T13:20:00Z",
        state: "ARRIVED",
        recordedAt: "2028-12-07T13:20:00Z",
      },
      {
        appointmentId: "appt-2145",
        patientProfileId: "patient-appt-2145",
        source: "PATIENT_QR",
        arrivedAt: "2028-12-07T13:25:00Z",
        state: "ARRIVED",
        recordedAt: "2028-12-07T13:25:00Z",
      },
    ],
  });
  api.claimNextReceptionAppointment.mockResolvedValue({
    appointmentId: "appt-2115",
  });

  render(<IntakeScreen />);

  await screen.findByText("Nguyễn Hữu Vinh");
  await user.click(screen.getByRole("button", { name: /Gọi lượt tiếp theo/i }));
  await waitFor(() =>
    expect(api.claimNextReceptionAppointment).toHaveBeenCalledWith([
      "appt-2115",
      "appt-2145",
      "appt-2045",
    ]),
  );
});

it("moves checked-in appointments out of waiting list into the 'Đã tiếp nhận' tab", async () => {
  const user = userEvent.setup();
  api.listReceptionAppointments.mockResolvedValue({
    items: [
      {
        ...makeAppointment(
          "appt-done",
          "Bệnh Nhân Đã Tiếp Nhận",
          "2028-12-07T02:00:00Z",
        ),
        status: "CHECKED_IN",
        visitId: "visit-1",
        examFeePaid: true,
      },
      makeAppointment("appt-2045", "Nguyễn Xuân Long", "2028-12-07T13:45:00Z"),
    ],
  });
  api.listReceptionArrivals.mockResolvedValue({ items: [] });

  render(<IntakeScreen />);

  await screen.findByText("Nguyễn Xuân Long");
  expect(screen.queryByText("Bệnh Nhân Đã Tiếp Nhận")).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: /Đã tiếp nhận/i }));
  expect(await screen.findByText("Bệnh Nhân Đã Tiếp Nhận")).toBeInTheDocument();
  expect(screen.queryByText("Nguyễn Xuân Long")).not.toBeInTheDocument();
});

it("interleaves unpaid appointments and doctor-routed cash clinical orders in FIFO order and opens inline cash payment", async () => {
  const user = userEvent.setup();
  api.listReceptionAppointments.mockResolvedValue({
    items: [
      makeAppointment(
        "appt-unpaid-1",
        "Bệnh Nhân Chưa TT 1",
        "2028-12-07T14:00:00Z",
      ),
      {
        ...makeAppointment(
          "appt-paid-qr",
          "Bệnh Nhân Đã TT QR",
          "2028-12-07T13:00:00Z",
        ),
        examFeePaid: true,
      },
    ],
  });
  api.listReceptionArrivals.mockResolvedValue({
    items: [
      {
        appointmentId: "appt-unpaid-1",
        patientProfileId: "patient-appt-unpaid-1",
        source: "RECEPTIONIST",
        arrivedAt: "2028-12-07T13:30:00Z",
        state: "ARRIVED",
        recordedAt: "2028-12-07T13:30:00Z",
      },
    ],
  });
  api.listClinicalOrderingRounds.mockResolvedValue({
    items: [
      {
        roundId: "round-cash-1",
        visitId: "visit-cash-1",
        patientProfileId: "patient-cash-1",
        patientName: "Bệnh Nhân Chỉ Định Tiền Mặt",
        roundNumber: 1,
        orderedAt: "2028-12-07T13:20:00Z",
        cashCounterQueuedAt: "2028-12-07T13:25:00Z",
        orders: [
          {
            orderId: "order-1",
            orderCode: "ORD-1",
            orderingRoundId: "round-cash-1",
            roundNumber: 1,
            serviceId: "svc-img",
            serviceName: "Chụp X-quang khớp gối",
            serviceType: "IMAGING",
            clinicalReason: "Đau gối",
            bodyArea: "Khớp gối",
            priceSnapshot: 250000,
            orderStatus: "ORDERED",
            paymentStatus: "PENDING_PAYMENT",
            diagnostic: null,
            laboratoryAssignment: null,
          },
        ],
      },
      {
        roundId: "round-qr-only",
        visitId: "visit-qr-only",
        patientProfileId: "patient-qr-only",
        patientName: "Bệnh Nhân Đang Quét QR Ở Phòng BS",
        roundNumber: 1,
        orderedAt: "2028-12-07T13:10:00Z",
        cashCounterQueuedAt: null,
        orders: [
          {
            orderId: "order-2",
            orderCode: "ORD-2",
            orderingRoundId: "round-qr-only",
            roundNumber: 1,
            serviceId: "svc-img",
            serviceName: "Siêu âm",
            serviceType: "IMAGING",
            clinicalReason: "Đau vai",
            bodyArea: "Vai",
            priceSnapshot: 150000,
            orderStatus: "ORDERED",
            paymentStatus: "PENDING_PAYMENT",
            diagnostic: null,
            laboratoryAssignment: null,
          },
        ],
      },
    ],
  });
  api.claimNextReceptionAppointment.mockResolvedValue({
    appointmentId: "visit-cash-1",
  });

  render(<IntakeScreen />);

  await screen.findByText("Bệnh Nhân Chỉ Định Tiền Mặt");
  // Bệnh nhân đang quét QR ở phòng BS (cashCounterQueuedAt === null) KHÔNG xuất hiện ở luồng quầy
  expect(
    screen.queryByText("Bệnh Nhân Đang Quét QR Ở Phòng BS"),
  ).not.toBeInTheDocument();
  // Bệnh nhân đã thanh toán phí khám KHÔNG nằm trong luồng chờ chính
  expect(screen.queryByText("Bệnh Nhân Đã TT QR")).not.toBeInTheDocument();

  const rows = screen.getAllByRole("row").slice(1);
  // 13:25 (cash clinical) trước 13:30 (unpaid appointment)
  expect(rows[0]).toHaveTextContent("Bệnh Nhân Chỉ Định Tiền Mặt");
  expect(rows[1]).toHaveTextContent("Bệnh Nhân Chưa TT 1");

  await user.click(screen.getByRole("button", { name: /Gọi lượt tiếp theo/i }));
  await waitFor(() =>
    expect(api.claimNextReceptionAppointment).toHaveBeenCalledWith([
      "visit-cash-1",
      "appt-unpaid-1",
    ]),
  );
  expect(await screen.findByTestId("cash-payment-form")).toHaveTextContent(
    "Thu tiền mặt chỉ định · Bệnh Nhân Chỉ Định Tiền Mặt",
  );
});
