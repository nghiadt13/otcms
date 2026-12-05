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
