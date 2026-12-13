import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { VisitScreen } from "./LiveVisitScreens";
const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", () => ({
  apiRequest: request,
  fetchBlob: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("./ReceptionProvider", () => ({
  useReception: () => ({ pending: false }),
}));
beforeEach(() => {
  request.mockReset();
});
it("shows administrative progress without requesting result sheets", async () => {
  request.mockImplementation((path: string) => {
    if (path.includes("/progress"))
      return Promise.resolve({
        visitId: "visit-1",
        status: "CLOSED",
        currentStage: "CLOSED",
        arrivedAt: "2026-11-18T01:00:00Z",
        currentRoom: null,
        queueNumber: null,
        peopleAhead: null,
        beingCalled: false,
        serviceOrders: [],
      });
    return Promise.resolve({
      items: [
        {
          visitId: "visit-1",
          patientId: "patient-1",
          patientName: "An",
          status: "CLOSED",
          arrivedAt: "2026-11-18T01:00:00Z",
        },
      ],
      hasMore: false,
    });
  });
  render(<VisitScreen />);
  expect(await screen.findByText("An")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Tiến trình" }));
  expect(await screen.findByRole("dialog")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Xem / in PDF" }),
  ).not.toBeInTheDocument();
  expect(
    request.mock.calls.some(([path]) => path.endsWith("/result-sheets")),
  ).toBe(false);
});

it("shows DataLoading while fetching and renders compact patient search list", async () => {
  const user = userEvent.setup();
  let resolveVisits: ((value: unknown) => void) | undefined;
  request.mockImplementation((path: string) => {
    if (path.startsWith("/api/v1/patient-profiles")) {
      return Promise.resolve({
        content: [
          {
            patientProfileId: "p-123",
            patientCode: "BN-000123",
            fullName: "Trần Thị B",
            phoneCanonical: "0901234567",
            dateOfBirth: "1995-05-10",
          },
        ],
      });
    }
    if (!resolveVisits) {
      return new Promise((resolve) => {
        resolveVisits = resolve;
      });
    }
    return Promise.resolve({ items: [], hasMore: false });
  });

  render(<VisitScreen />);
  expect(
    screen.getByRole("status", { name: "Đang tải dữ liệu" }),
  ).toBeInTheDocument();

  resolveVisits!({ items: [], hasMore: false });
  expect(await screen.findByText("0 mục")).toBeInTheDocument();

  await user.type(
    screen.getByLabelText("Tên, số điện thoại hoặc mã bệnh nhân"),
    "Trần Thị B",
  );
  await user.click(screen.getByRole("button", { name: "Tìm bệnh nhân" }));

  const list = await screen.findByRole("list", {
    name: "Kết quả tìm bệnh nhân",
  });
  expect(list).toHaveTextContent("BN-000123 · 0901234567 · 10/05/1995");
  await user.click(screen.getByRole("button", { name: /Trần Thị B/ }));

  expect(
    screen.queryByRole("list", { name: "Kết quả tìm bệnh nhân" }),
  ).not.toBeInTheDocument();
  expect(request).toHaveBeenCalledWith(
    expect.stringContaining("patientId=p-123"),
    expect.anything(),
  );
});
