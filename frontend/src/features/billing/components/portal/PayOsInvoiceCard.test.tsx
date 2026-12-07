import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { BillingInvoice } from "../../api/payOsPaymentApi";
import { PayOsInvoiceCard } from "./PayOsInvoiceCard";

function makeInvoice(patch: Partial<BillingInvoice> = {}): BillingInvoice {
  return {
    id: "inv-1",
    invoiceNumber: "OTC-20261207-258E187C",
    appointmentId: "apt-1",
    visitId: null,
    status: "OPEN",
    totalAmount: 3000,
    paidAmount: 0,
    outstandingBalance: 3000,
    issuedAt: "2026-12-07T02:00:00Z",
    patientName: "Nguyễn Xuân Long",
    patientCode: "BN-000123",
    doctorName: "BS. Nguyễn Văn Xuân",
    scheduledStartTime: "2026-12-07T01:00:00Z",
    scheduledEndTime: "2026-12-07T01:30:00Z",
    items: [
      {
        id: "item-1",
        lineNumber: 1,
        serviceId: "svc-1",
        description: "Khám chuyên khoa Chấn thương Chỉnh hình",
        quantity: 1,
        unitPrice: 3000,
        lineTotal: 3000,
        status: "PENDING",
      },
    ],
    ...patch,
  };
}

describe("PayOsInvoiceCard", () => {
  it("hiển thị người bệnh, bác sĩ khám và giờ khám dự kiến khi có dữ liệu", () => {
    render(<PayOsInvoiceCard invoice={makeInvoice()} />);

    expect(screen.getByText("Nguyễn Xuân Long")).toBeInTheDocument();
    expect(screen.getByText(/BN-000123/)).toBeInTheDocument();
    expect(screen.getByText("BS. Nguyễn Văn Xuân")).toBeInTheDocument();
    expect(screen.getByText("07/12/2026 · 08:00 – 08:30")).toBeInTheDocument();
  });

  it("không hiện khối thông tin bổ sung khi chưa có metadata", () => {
    render(
      <PayOsInvoiceCard
        invoice={makeInvoice({
          patientName: null,
          patientCode: null,
          doctorName: null,
          scheduledStartTime: null,
          scheduledEndTime: null,
        })}
      />,
    );

    expect(screen.queryByText("Người bệnh")).not.toBeInTheDocument();
    expect(screen.queryByText("Bác sĩ khám")).not.toBeInTheDocument();
  });
});
