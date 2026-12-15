import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/apiError";
import { ActivityLogManagement } from "./ActivityLogManagement";
import { formatAppMessage } from "@/lib/messages/appMessages";
const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));
const item = {
  id: "room:11111111-1111-1111-1111-111111111111",
  occurredAt: "2026-11-01T02:00:00Z",
  actorUsername: "admin",
  actorRole: "ADMIN",
  category: "ROOM",
  action: "CREATE_ROOM",
  actionRole: null,
  statusAfter: null,
  recordType: "ROOM",
  recordLabel: "P.101",
  reason: null,
  allowedActions: ["view"],
};
const noShow = {
  ...item,
  id: "appointment:22222222-2222-2222-2222-222222222222",
  occurredAt: "2026-11-01T01:00:00Z",
  actorUsername: "receptionist2",
  actorRole: "RECEPTIONIST",
  category: "APPOINTMENT",
  action: "STATUS_CHANGED",
  statusAfter: "NO_SHOW",
  recordType: "APPOINTMENT",
  recordLabel: "Nguyễn Xuân Long (BN-000001)",
  reason: "Hết ca làm việc của bác sĩ, bệnh nhân không đến",
};
beforeEach(() => {
  request.mockReset();
  request.mockImplementation(async (path: string) => {
    if (!path.includes("?"))
      return { ...item, recordCode: "P.101", systemNote: null };
    const q = new URL(path, "http://local").searchParams;
    const cursor = q.get("cursor");
    return {
      items: [item, noShow],
      size: 20,
      nextCursor: cursor ? null : "cursor-2",
      hasMore: !cursor,
    };
  });
});
it("loads the real endpoint, paginates on the server and resets pagination after filtering", async () => {
  render(<ActivityLogManagement />);
  await screen.findByText("Trang 1");
  const q = new URL(request.mock.calls[0][0], "http://local").searchParams;
  expect(
    (Date.parse(q.get("to")!) - Date.parse(q.get("from")!)) / 86400000,
  ).toBe(6);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Sau" }));
  await screen.findByText("Trang 2");
  expect(
    new URL(request.mock.calls.at(-1)![0], "http://local").searchParams.get(
      "cursor",
    ),
  ).toBe("cursor-2");
  await user.selectOptions(screen.getByLabelText("Loại hành động"), "ROOM");
  await waitFor(() =>
    expect(
      new URL(request.mock.calls.at(-1)![0], "http://local").searchParams.get(
        "cursor",
      ),
    ).toBeNull(),
  );
  expect(
    new URL(request.mock.calls.at(-1)![0], "http://local").searchParams.get(
      "action",
    ),
  ).toBe("ROOM");
});
it("keeps existing results and does not fetch when dates are reversed", async () => {
  render(<ActivityLogManagement />);
  await screen.findByText("P.101", { exact: false });
  const calls = request.mock.calls.length;
  fireEvent.change(screen.getByLabelText("Từ ngày"), {
    target: { value: "2099-01-01" },
  });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    formatAppMessage("MSG-54"),
  );
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(request).toHaveBeenCalledTimes(calls);
});
it("opens a read-only detail without old or new values", async () => {
  render(<ActivityLogManagement />);
  await screen.findByText("Trang 1");
  const user = userEvent.setup();
  await user.click(
    screen.getAllByRole("button", { name: /Xem chi tiết hoạt động lúc/ })[0],
  );
  const dialog = await screen.findByRole("dialog");
  await within(dialog).findByText("Mã bản ghi");
  expect(
    within(dialog)
      .getAllByRole("button")
      .map((b) => b.textContent),
  ).toEqual(["Đóng"]);
  expect(within(dialog).queryByText(/trước|sau/i)).toBeNull();
  expect(request.mock.calls.some(([path]) => path.includes("/room%3A"))).toBe(
    true,
  );
});
it("shows backend failure with retry, without manufacturing audit rows", async () => {
  request.mockRejectedValueOnce(new ApiError(500, { code: "MSG-04" }));
  render(<ActivityLogManagement />);
  await screen.findByText(formatAppMessage("MSG-04"));
  await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  await screen.findByText("Trang 1");
});
it("names the action, the record and the reason in words admins recognise", async () => {
  render(<ActivityLogManagement />);
  await screen.findByText("Trang 1");
  expect(
    screen.getByText(
      (_, el) =>
        el?.tagName === "TD" &&
        /, 01\/11\/2026 · 2 hoạt động$/.test(el.textContent ?? ""),
    ),
  ).toBeInTheDocument();
  const row = screen.getByText("Đánh dấu không đến").closest("tr")!;
  expect(within(row).getAllByText("Lịch hẹn")).toHaveLength(2);
  expect(
    within(row).getByText("Nguyễn Xuân Long (BN-000001)"),
  ).toBeInTheDocument();
  expect(
    within(row).getByText("Hết ca làm việc của bác sĩ, bệnh nhân không đến"),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Thao tác khác/)).toBeNull();
});
