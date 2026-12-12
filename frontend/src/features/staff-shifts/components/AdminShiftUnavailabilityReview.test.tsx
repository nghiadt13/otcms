import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock("@/lib/api/client", () => api);
vi.mock("@/lib/messages/notify", () => ({
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));

import { AdminShiftUnavailabilityReview } from "./AdminShiftUnavailabilityReview";

const request = {
  id: "req-1",
  status: "PENDING",
  reason: "Nhà có việc",
  staffProfileId: "doc-1",
  staffName: "BS. Trần Minh Khang",
  staffRole: "DOCTOR",
  startsAt: "2026-12-10T17:00:00Z",
  endsAt: "2026-12-11T17:00:00Z",
  createdAt: "2026-12-09T01:00:00Z",
  resolutionNote: null,
  version: 0,
};

beforeEach(() => {
  api.apiRequest.mockReset();
  api.apiRequest.mockImplementation(
    (url: string, init?: { method?: string }) => {
      if (url.includes("/counts"))
        return Promise.resolve({
          pending: 1,
          approved: 0,
          rejected: 0,
          withdrawn: 0,
        });
      if (url.includes("/impact"))
        return Promise.resolve({
          request,
          shifts: [
            {
              id: "s1",
              startsAt: "2026-12-11T00:30:00Z",
              endsAt: "2026-12-11T04:30:00Z",
              roomName: "P101",
            },
          ],
          appointments: [],
          activeCareCount: 0,
          canApprove: true,
        });
      if (url.includes("/decision") && init?.method === "POST")
        return Promise.resolve(request);
      return Promise.resolve({
        items: [request],
        page: 0,
        size: 20,
        totalItems: 1,
        totalPages: 1,
      });
    },
  );
});

it("tự chọn yêu cầu đầu tiên, hiện tác động và lối tắt chuyển khung trực", async () => {
  render(<AdminShiftUnavailabilityReview shiftsHref="/admin/staff-shifts" />);
  expect(
    await screen.findByRole("heading", { name: "BS. Trần Minh Khang" }),
  ).toBeInTheDocument();
  expect(
    await screen.findByText("Ca làm việc bị ảnh hưởng"),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Chuyển khung trực" }),
  ).toHaveAttribute("href", expect.stringContaining("staffId=doc-1"));
  expect(screen.getByRole("tab", { name: /Chờ duyệt/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

it("từ chối bắt buộc nhập lý do ngay trong panel", async () => {
  const user = userEvent.setup();
  render(<AdminShiftUnavailabilityReview />);
  await user.click(await screen.findByRole("button", { name: "Từ chối" }));
  const send = screen.getByRole("button", { name: "Gửi từ chối" });
  expect(send).toBeDisabled();
  await user.type(screen.getByLabelText(/Lý do từ chối/), "Trùng lịch");
  expect(send).toBeEnabled();
  await user.click(send);
  await waitFor(() =>
    expect(api.apiRequest).toHaveBeenCalledWith(
      expect.stringContaining("decision=REJECT"),
      expect.objectContaining({ method: "POST" }),
    ),
  );
});
