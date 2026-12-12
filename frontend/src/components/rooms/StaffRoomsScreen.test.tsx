import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StaffRoomsScreen } from "./StaffRoomsScreen";

const api = vi.hoisted(() => ({
  listStaffRoomsPage: vi.fn(),
  getStaffRoom: vi.fn(),
  getStaffRoomOccupants: vi.fn(),
}));
vi.mock("@/lib/api/staffRoomsApi", () => api);

const room = (overrides: Record<string, unknown>) => ({
  id: "r1",
  code: "E-1",
  name: "Phòng khám 1",
  type: "EXAMINATION",
  description: "",
  capabilities: ["Khám chỉnh hình"],
  supportedServiceCount: 1,
  responsibleStaff: [],
  active: true,
  ...overrides,
});

const pageResult = (
  items: Record<string, unknown>[],
  overrides: Record<string, unknown> = {},
) => ({
  items,
  page: 0,
  size: 6,
  totalItems: items.length,
  totalPages: items.length === 0 ? 0 : 1,
  availableTypes: ["EXAMINATION", "IMAGING"],
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  api.listStaffRoomsPage.mockResolvedValue(
    pageResult([
      room({}),
      room({
        id: "r2",
        code: "X-1",
        name: "Phòng X-quang",
        type: "IMAGING",
        active: false,
      }),
    ]),
  );
});
afterEach(cleanup);

it("lists the rooms of the role and requests filtered results from backend", async () => {
  render(<StaffRoomsScreen />);
  expect(await screen.findByText("Phòng khám 1")).toBeTruthy();
  expect(screen.getByText("Phòng X-quang")).toBeTruthy();

  api.listStaffRoomsPage.mockResolvedValueOnce(
    pageResult([
      room({
        id: "r2",
        code: "X-1",
        name: "Phòng X-quang",
        type: "IMAGING",
        active: false,
      }),
    ]),
  );
  fireEvent.change(screen.getByLabelText("Tình trạng"), {
    target: { value: "inactive" },
  });
  await waitFor(() =>
    expect(api.listStaffRoomsPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 0, size: 6, active: false }),
      expect.any(AbortSignal),
    ),
  );
  await waitFor(() => expect(screen.queryByText("Phòng khám 1")).toBeNull());
  expect(screen.getByText("Phòng X-quang")).toBeTruthy();
});

it("paginates 6 rooms per page via backend", async () => {
  api.listStaffRoomsPage.mockResolvedValueOnce(
    pageResult([room({})], { page: 0, size: 6, totalItems: 8, totalPages: 2 }),
  );
  render(<StaffRoomsScreen showOccupants hideReceptionCounters />);
  expect(await screen.findByText("8 bản ghi · Trang 1/2")).toBeTruthy();

  api.listStaffRoomsPage.mockResolvedValueOnce(
    pageResult([room({ id: "r7", code: "P107", name: "Phòng 107" })], {
      page: 1,
      size: 6,
      totalItems: 8,
      totalPages: 2,
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Sau" }));
  await waitFor(() =>
    expect(api.listStaffRoomsPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, size: 6, excludeReception: true }),
      expect.any(AbortSignal),
    ),
  );
  expect(await screen.findByText("Phòng 107")).toBeTruthy();
});

it("opens a room detail and shows the MSG-50 text when the room is out of scope", async () => {
  api.getStaffRoom.mockResolvedValueOnce(room({ description: "Tầng 2" }));
  render(<StaffRoomsScreen />);
  fireEvent.click(
    (await screen.findAllByRole("button", { name: "Chi tiết" }))[0],
  );
  expect(await screen.findByText("Tầng 2")).toBeTruthy();

  api.getStaffRoom.mockRejectedValueOnce(
    Object.assign(new Error("x"), { code: "MSG-50", name: "ApiError" }),
  );
  fireEvent.click(screen.getAllByRole("button", { name: "Chi tiết" })[1]);
  await waitFor(() => expect(api.getStaffRoom).toHaveBeenCalledTimes(2));
});

it("shows an error with retry when loading fails", async () => {
  api.listStaffRoomsPage.mockRejectedValueOnce(new Error("down"));
  render(<StaffRoomsScreen />);
  expect(await screen.findByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(await screen.findByText("Phòng khám 1")).toBeTruthy();
});

it("shows responsible staff, in-room patients, and waiting patients without description in receptionist mode", async () => {
  api.getStaffRoom.mockResolvedValueOnce(
    room({
      description: "Mô tả dài không cần hiển thị",
      responsibleStaff: [{ fullName: "BS. Nguyễn Văn A", role: "DOCTOR" }],
    }),
  );
  api.getStaffRoomOccupants.mockResolvedValueOnce({
    roomId: "r1",
    count: 1,
    occupants: [
      {
        patientProfileId: "p1",
        fullName: "Trần Thị B",
        queueNumber: 1,
        stage: "EXAM",
        status: "IN_EXAMINATION",
      },
    ],
    waitingCount: 1,
    waiting: [
      {
        patientProfileId: "p2",
        fullName: "Lê Văn C",
        queueNumber: 2,
        stage: "EXAM",
        status: "WAITING",
      },
    ],
  });

  render(<StaffRoomsScreen showOccupants />);
  fireEvent.click(
    (await screen.findAllByRole("button", { name: "Chi tiết" }))[0],
  );

  expect(await screen.findByText("BS. Nguyễn Văn A")).toBeTruthy();
  expect(await screen.findByText("Trần Thị B")).toBeTruthy();
  expect(await screen.findByText("Lê Văn C")).toBeTruthy();
  expect(screen.getByText("Đang ở trong phòng (1)")).toBeTruthy();
  expect(screen.getByText("Đang xếp hàng vào phòng (1)")).toBeTruthy();
  expect(screen.queryByText("Mô tả dài không cần hiển thị")).toBeNull();
});
