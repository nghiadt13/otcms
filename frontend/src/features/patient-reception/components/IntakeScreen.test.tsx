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
vi.mock("./CheckInDialog", () => ({ CheckInDialog: () => <div data-testid="checkin-dialog" /> }));
vi.mock("./IntakeAppointmentDetail", () => ({ IntakeAppointmentDetail: () => null }));
vi.mock("./ReceptionArrivalQr", () => ({ ReceptionArrivalQr: () => null }));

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
  api.claimNextReceptionAppointment.mockResolvedValue({ appointmentId: "appt-2045" });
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
  api.claimNextReceptionAppointment.mockResolvedValue({ appointmentId: "appt-2115" });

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
        ...makeAppointment("appt-done", "Bệnh Nhân Đã Tiếp Nhận", "2028-12-07T02:00:00Z"),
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
