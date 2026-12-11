import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ServiceRoomQueue } from "./ServiceRoomQueue";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));

it("cho phép lễ tân đưa người vắng về hàng dịch vụ", async () => {
  request.mockImplementation(
    async (path: string, options?: { method?: string }) => {
      if (path.startsWith("/api/v1/staff/rooms"))
        return {
          items: [
            {
              id: "lab",
              type: "LABORATORY",
              active: true,
              displayLabel: "Phòng xét nghiệm",
            },
          ],
        };
      if (options?.method === "POST") return {};
      return {
        entries: [
          {
            entryId: "e1",
            queueNumber: 4,
            status: "ABSENT",
            patient: { fullName: "An" },
          },
        ],
      };
    },
  );
  render(<ServiceRoomQueue role="reception" />);
  fireEvent.click(await screen.findByRole("button", { name: "Đưa lại hàng" }));
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/api/v1/queue/entries/e1/return",
      expect.objectContaining({ method: "POST" }),
    ),
  );
});

it("cho kỹ thuật viên đánh dấu vắng sau khi bệnh nhân được gọi", async () => {
  request.mockReset();
  request.mockImplementation(
    async (path: string, options?: { method?: string }) => {
      if (path.startsWith("/api/v1/staff/rooms"))
        return {
          items: [
            {
              id: "lab",
              type: "LABORATORY",
              active: true,
              displayLabel: "Phòng xét nghiệm",
            },
          ],
        };
      if (options?.method === "POST") return {};
      return {
        entries: [
          {
            entryId: "e2",
            queueNumber: 5,
            status: "CALLED",
            patient: { fullName: "Bình" },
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
    },
  );
  render(<ServiceRoomQueue role="laboratory" />);
  const detailLink = await screen.findByRole("link", {
    name: "Chi tiết chỉ định",
  });
  expect(detailLink).toHaveAttribute(
    "href",
    "/laboratory/orders/ord-1?from=queue",
  );
  fireEvent.click(await screen.findByRole("button", { name: "Đánh dấu vắng" }));
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/api/v1/queue/entries/e2/absence",
      expect.objectContaining({ method: "POST" }),
    ),
  );
  expect(
    screen.queryByRole("button", { name: "Đưa lại hàng" }),
  ).not.toBeInTheDocument();
  // Chỉ có 1 phòng thì hiện nhãn tĩnh, không hiện dropdown thừa.
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  expect(screen.getByText("Phòng xét nghiệm")).toBeInTheDocument();
});
