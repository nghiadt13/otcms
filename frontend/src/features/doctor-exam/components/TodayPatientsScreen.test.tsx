import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/apiError";
import type {
  RoomQueueEntry,
  TodayPatient,
  TodayServiceOrder,
} from "../types/doctorExam";
import { TodayPatientsScreen } from "./TodayPatientsScreen";

// Màn "Bệnh nhân hôm nay" chạy trên API giả đặt ở ranh giới DoctorExamApi: kiểm tra nhóm, nút gọi tiếp,
// dòng "Đang gọi" và lỗi MSG-42/MSG-41 (R4-19). Chỉ giả lập toast và API.
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/messages/notify", () => ({
  notifySuccess: notify.success,
  notifyError: notify.error,
  notifyWarning: vi.fn(),
}));

const api = vi.hoisted(() => ({
  listTodayPatients: vi.fn(),
  getCurrentRoomId: vi.fn(),
  listRoomQueue: vi.fn(),
  callNextPatient: vi.fn(),
  markQueueEntryAbsent: vi.fn(),
}));
vi.mock("../api/doctorExamApi", () => ({ getDoctorExamApi: () => api }));

function patient(
  visitId: string | null,
  patch: Partial<TodayPatient> & { name: string },
): TodayPatient {
  const { name, ...rest } = patch;
  return {
    appointmentId: null,
    visitId,
    patientProfileId: null,
    patientName: name,
    age: 40,
    sex: "Nam",
    patientCode: null,
    serviceName: "Khám cơ xương khớp",
    scheduledAt: null,
    queueNumber: null,
    source: "BOOKED",
    status: "WAITING_FOR_EXAMINATION",
    ...rest,
  };
}

const order = (status: TodayServiceOrder["status"]): TodayServiceOrder => ({
  id: `order-${status}`,
  serviceName: "Máu tổng quát",
  status,
  paymentStatus: "PAID",
});

function entry(
  visitId: string,
  patch: Partial<RoomQueueEntry>,
): RoomQueueEntry {
  return {
    id: `entry-${visitId}`,
    visitId,
    queueNumber: 1,
    stage: "EXAM",
    status: "WAITING",
    sortOrder: 1,
    ...patch,
  };
}

const PATIENTS: TodayPatient[] = [
  patient("v-done", {
    name: "Phạm Thu Hà",
    status: "COMPLETED",
    queueNumber: 1,
  }),
  patient("v-review", {
    name: "Lê Quang Huy",
    status: "AWAITING_CONCLUSION",
    queueNumber: 2,
    serviceOrders: [order("RESULTS_AVAILABLE")],
  }),
  patient("v-wait", { name: "Nguyễn Văn An", queueNumber: 3 }),
  patient("v-walk", {
    name: "Đỗ Thanh Bình",
    queueNumber: 4,
    source: "WALK_IN",
  }),
  patient("v-ct", {
    name: "Trần Thị Bích",
    status: "AWAITING_CONCLUSION",
    queueNumber: 5,
    serviceOrders: [order("ORDERED")],
  }),
  patient(null, { name: "Hoàng Minh Tuấn", status: "NOT_ARRIVED" }),
];

// Trạng thái hàng phòng gộp 1:1 giả lập; các test đổi nó trước khi mở màn.
let unifiedQueue: RoomQueueEntry[] = [];

beforeEach(() => {
  notify.success.mockReset();
  notify.error.mockReset();
  unifiedQueue = [
    entry("v-review", { stage: "RESULT_REVIEW", queueNumber: 2, sortOrder: 1 }),
    entry("v-wait", { stage: "EXAM", queueNumber: 3, sortOrder: 1 }),
    entry("v-walk", { stage: "EXAM", queueNumber: 4, sortOrder: 2 }),
  ];
  api.listTodayPatients.mockReset().mockResolvedValue(PATIENTS);
  api.getCurrentRoomId.mockReset().mockResolvedValue("room-1");
  api.listRoomQueue.mockReset().mockImplementation(async () => unifiedQueue);
  api.callNextPatient.mockReset();
  api.markQueueEntryAbsent.mockReset();
});

function rowOf(name: string): HTMLElement {
  const table = screen.getByRole("table");
  return within(table).getByText(name).closest("tr") as HTMLElement;
}

describe("Bệnh nhân hôm nay: nhóm", () => {
  it("gộp đã có kết quả và chờ khám vào 1 hàng chờ duy nhất, rồi cận lâm sàng và các lượt khác", async () => {
    render(<TodayPatientsScreen />);
    const table = await screen.findByRole("table");
    const texts = within(table)
      .getAllByRole("row")
      .map((row) => row.textContent ?? "");
    const at = (needle: string) => texts.findIndex((t) => t.includes(needle));
    const sequence = [
      "Hàng chờ khám & đọc kết quả(3)",
      "Lê Quang Huy",
      "Nguyễn Văn An",
      "Đỗ Thanh Bình",
      "Đang làm cận lâm sàng(1)",
      "Trần Thị Bích",
      "Các lượt khác(1)",
    ].map(at);

    expect(within(table).queryByText("Phạm Thu Hà")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Đã hoàn tất/ }),
    ).not.toBeInTheDocument();
    expect(sequence.every((index) => index >= 0)).toBe(true);
    expect([...sequence].sort((a, b) => a - b)).toEqual(sequence);
  });

  it("người đã có kết quả mở thẳng mục cận lâm sàng, lượt khác mở tổng quan", async () => {
    render(<TodayPatientsScreen />);
    await screen.findByRole("table");
    expect(
      within(rowOf("Lê Quang Huy")).getByRole("link", { name: /Mở lượt khám/ }),
    ).toHaveAttribute(
      "href",
      "/doctor/visits/v-review/examination#paraclinical",
    );
    expect(
      within(rowOf("Nguyễn Văn An")).getByRole("link", {
        name: /Xem lượt khám/,
      }),
    ).toHaveAttribute("href", "/doctor/visits/v-wait");
  });

  it("nhóm cận lâm sàng chỉ xem: không có nút gọi trong dòng", async () => {
    render(<TodayPatientsScreen />);
    await screen.findByRole("table");
    expect(within(rowOf("Trần Thị Bích")).queryByRole("button")).toBeNull();
  });

  it("bộ lọc trạng thái vẫn hoạt động: chọn Chờ khám chỉ còn người chờ khám", async () => {
    render(<TodayPatientsScreen />);
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: /Chờ khám\s*2/ }));
    const table = screen.getByRole("table");
    expect(within(table).getByText("Nguyễn Văn An")).toBeInTheDocument();
    expect(within(table).queryByText("Lê Quang Huy")).toBeNull();
  });
});

describe("Bệnh nhân hôm nay: gọi bệnh nhân theo 1 luồng duy nhất", () => {
  it("không trực phòng nào: ẩn nút gọi, báo ngắn và không hỏi hàng phòng", async () => {
    api.getCurrentRoomId.mockResolvedValue(null);
    render(<TodayPatientsScreen />);
    expect(
      await screen.findByText(/Bạn không trực phòng khám nào/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Gọi bệnh nhân tiếp theo/ }),
    ).not.toBeInTheDocument();
    expect(api.listRoomQueue).not.toHaveBeenCalled();
  });

  it("bấm Gọi bệnh nhân tiếp theo gọi không truyền stage, hiện 'Đang gọi' rồi tải lại hàng", async () => {
    api.callNextPatient.mockImplementation(async () => {
      unifiedQueue = unifiedQueue.map((item, index) =>
        index === 0 ? { ...item, status: "CALLED" } : item,
      );
      return { message: "MSG-43", entry: unifiedQueue[0] };
    });
    render(<TodayPatientsScreen />);

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Gọi bệnh nhân tiếp theo (3)",
      }),
    );

    expect(api.callNextPatient).toHaveBeenCalledWith("room-1");
    expect(
      await screen.findByText("Đang gọi: Số 2 – Đọc kết quả"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Đánh dấu vắng" }),
    ).toBeInTheDocument();
    expect(
      within(rowOf("Lê Quang Huy")).getByText("Đang gọi"),
    ).toBeInTheDocument();
    expect(
      within(rowOf("Lê Quang Huy")).getByRole("link", { name: /Mở lượt khám/ }),
    ).toBeInTheDocument();
    expect(api.listTodayPatients.mock.calls.length).toBeGreaterThan(1);
    expect(api.listRoomQueue).toHaveBeenCalledWith(
      "room-1",
      undefined,
      expect.anything(),
    );
    expect(notify.error).not.toHaveBeenCalled();
  });

  it("mở màn khi đang có người được gọi thì hiện dòng Đang gọi ngay", async () => {
    unifiedQueue = [
      entry("v-wait", { queueNumber: 3, status: "CALLED", sortOrder: 1 }),
    ];
    render(<TodayPatientsScreen />);
    expect(
      await screen.findByText("Đang gọi: Số 3 – Khám"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Đánh dấu vắng" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Gọi bệnh nhân tiếp theo/ }),
    ).toBeDisabled();
  });

  it("khi đang khám dở một bệnh nhân thì hiện thẻ Đang khám hiện tại và khóa nút gọi", async () => {
    api.listTodayPatients.mockResolvedValue([
      patient("v-exam", {
        name: "Phạm Minh Đức",
        status: "IN_EXAMINATION",
        queueNumber: 5,
      }),
    ]);
    unifiedQueue = [
      entry("v-wait", { queueNumber: 6, status: "WAITING", sortOrder: 1 }),
    ];
    render(<TodayPatientsScreen />);
    expect(await screen.findByText("Đang khám hiện tại")).toBeInTheDocument();
    const callSection = screen.getByRole("region", { name: "Gọi bệnh nhân" });
    expect(within(callSection).getByText("Phạm Minh Đức")).toBeInTheDocument();
    expect(
      within(callSection).getByRole("link", { name: /Mở lượt khám/ }),
    ).toHaveAttribute("href", "/doctor/visits/v-exam");
    expect(
      screen.getByRole("button", { name: /Gọi bệnh nhân tiếp theo/ }),
    ).toBeDisabled();
  });

  it("bấm Đánh dấu vắng gọi API absence và tải lại hàng", async () => {
    const calledEntry = entry("v-wait", {
      id: "entry-wait-3",
      queueNumber: 3,
      status: "CALLED",
      sortOrder: 1,
    });
    unifiedQueue = [calledEntry];
    api.markQueueEntryAbsent.mockImplementation(async () => {
      unifiedQueue = [{ ...calledEntry, status: "ABSENT" }];
      return {
        message: "MSG-44",
        entry: { ...calledEntry, status: "ABSENT" },
      };
    });
    render(<TodayPatientsScreen />);

    await userEvent.click(
      await screen.findByRole("button", { name: "Đánh dấu vắng" }),
    );

    expect(api.markQueueEntryAbsent).toHaveBeenCalledWith("entry-wait-3");
    await waitFor(() =>
      expect(
        screen.queryByText("Đang gọi: Số 3 – Khám"),
      ).not.toBeInTheDocument(),
    );
  });

  it.each([
    ["MSG-42 khi phòng đang bận", 409, "MSG-42"],
    ["MSG-41 khi không còn ai chờ", 404, "MSG-41"],
  ])(
    "%s: báo lỗi bằng toast và không đổi hàng",
    async (_label, status, code) => {
      api.callNextPatient.mockRejectedValueOnce(
        new ApiError(status, { code: code as `MSG-${string}` }),
      );
      render(<TodayPatientsScreen />);

      await userEvent.click(
        await screen.findByRole("button", { name: /Gọi bệnh nhân tiếp theo/ }),
      );

      await waitFor(() =>
        expect(notify.error).toHaveBeenCalledWith(
          expect.objectContaining({ code }),
        ),
      );
      expect(screen.queryByText(/Đang gọi:/)).not.toBeInTheDocument();
      expect(api.listTodayPatients).toHaveBeenCalledTimes(1);
    },
  );
});
