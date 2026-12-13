import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { LaboratoryOrders } from "./LaboratoryOrders";

const { request, push } = vi.hoisted(() => ({
  request: vi.fn(),
  push: vi.fn(),
}));
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

it("gắn nhãn Chờ gọi trong danh sách chờ khi bệnh nhân chưa được gọi", async () => {
  request.mockImplementation(async (path: string) => {
    if (path === "/api/v1/laboratory/orders") {
      return {
        items: [
          {
            id: "ord-1",
            code: "SO-1",
            patientName: "Nguyễn Xuân Long",
            dateOfBirth: "2003-05-11",
            serviceName: "Xét nghiệm định lượng CRP",
            clinicalReason: "Theo dõi",
            paymentStatus: "PAID",
            orderStatus: "ORDERED",
            labStatus: "ASSIGNED",
            orderedAt: "2026-12-09T09:00:00Z",
          },
        ],
      };
    }
    if (path.startsWith("/api/v1/staff/rooms")) {
      return {
        items: [
          {
            id: "lab-1",
            type: "LABORATORY",
            active: true,
            displayLabel: "XN-01",
          },
        ],
      };
    }
    if (path.includes("/service-worklist")) {
      return {
        entries: [
          {
            entryId: "e1",
            queueNumber: 1,
            status: "WAITING",
            patient: { fullName: "Nguyễn Xuân Long" },
            orders: [
              {
                orderId: "ord-1",
                orderCode: "SO-1",
                serviceName: "Xét nghiệm định lượng CRP",
                status: "ORDERED",
                paid: true,
              },
            ],
          },
        ],
      };
    }
    return {};
  });

  render(<LaboratoryOrders screen="Danh sách chờ" />);
  expect(await screen.findByText("Chờ gọi")).toBeInTheDocument();
});

it("khóa nút Xác nhận lấy mẫu trên trang chi tiết khi bệnh nhân chưa được gọi", async () => {
  request.mockImplementation(async (path: string) => {
    if (path === "/api/v1/laboratory/orders") {
      return {
        items: [
          {
            id: "ord-1",
            code: "SO-1",
            patientName: "Nguyễn Xuân Long",
            dateOfBirth: "2003-05-11",
            serviceName: "Xét nghiệm định lượng CRP",
            clinicalReason: "Theo dõi",
            paymentStatus: "PAID",
            orderStatus: "ORDERED",
            labStatus: "ASSIGNED",
            orderedAt: "2026-12-09T09:00:00Z",
          },
        ],
      };
    }
    if (path.startsWith("/api/v1/staff/rooms")) {
      return {
        items: [
          {
            id: "lab-1",
            type: "LABORATORY",
            active: true,
            displayLabel: "XN-01",
          },
        ],
      };
    }
    if (path.includes("/service-worklist")) {
      return {
        entries: [
          {
            entryId: "e1",
            queueNumber: 1,
            status: "WAITING",
            patient: { fullName: "Nguyễn Xuân Long" },
            orders: [
              {
                orderId: "ord-1",
                orderCode: "SO-1",
                serviceName: "Xét nghiệm định lượng CRP",
                status: "ORDERED",
                paid: true,
              },
            ],
          },
        ],
      };
    }
    return {};
  });

  render(<LaboratoryOrders screen="Danh sách chờ" orderId="ord-1" />);
  expect(
    await screen.findByText(/chưa được gọi vào phòng/i),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Xác nhận lấy mẫu" }),
  ).toBeDisabled();
  expect(screen.getByRole("checkbox")).toHaveAttribute("aria-disabled", "true");
});
