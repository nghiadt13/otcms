import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  callNextPatient,
  getCurrentRoomId,
  listRoomQueue,
  markQueueEntryAbsent,
} from "./doctorExamLiveRoomQueue";

// Khóa hợp đồng hàng chờ phòng với BE (UC32): đường dẫn, khoảng thời gian kiểm tra ca như BE, và lệnh gọi
// tiếp gửi stage của hàng được chọn. Mock ở ranh giới apiRequest, không chạm mạng.
const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));

beforeEach(() => {
  request.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("hàng chờ phòng của bác sĩ đang trực", () => {
  it("hỏi phòng bằng ca phủ [now, now+1s], giống điều kiện BE dùng để cho phép gọi", async () => {
    vi.useFakeTimers({
      now: new Date("2026-11-29T02:00:00.000Z"),
      toFake: ["Date"],
    });
    request.mockResolvedValueOnce({
      items: [{ roomId: null }, { roomId: "room-7" }],
    });

    await expect(getCurrentRoomId()).resolves.toBe("room-7");
    expect(request).toHaveBeenCalledWith(
      "/api/v1/doctors/me/shifts?from=2026-11-29T02%3A00%3A00.000Z&to=2026-11-29T02%3A00%3A01.000Z",
      { signal: undefined },
    );
  });

  it("ngoài ca hoặc ca chưa gắn phòng thì không có phòng", async () => {
    request.mockResolvedValueOnce({ items: [{ roomId: null }] });
    await expect(getCurrentRoomId()).resolves.toBeNull();

    request.mockResolvedValueOnce({ items: [] });
    await expect(getCurrentRoomId()).resolves.toBeNull();
  });

  it("hàng đọc kết quả và hàng khám mới lấy theo stage của từng khu", async () => {
    request.mockResolvedValueOnce([]);
    await listRoomQueue("room-7", "RESULT_REVIEW");
    expect(request).toHaveBeenLastCalledWith(
      "/api/v1/queue/rooms/room-7?stage=RESULT_REVIEW",
      { signal: undefined },
    );

    request.mockResolvedValueOnce([]);
    await listRoomQueue("room-7", "EXAM");
    expect(request).toHaveBeenLastCalledWith(
      "/api/v1/queue/rooms/room-7?stage=EXAM",
      { signal: undefined },
    );
  });

  it("gọi tiếp là POST tới phòng kèm stage của hàng bác sĩ chọn", async () => {
    const entry = {
      id: "e1",
      visitId: "v-1",
      queueNumber: 2,
      stage: "RESULT_REVIEW",
      status: "CALLED",
      sortOrder: 1,
    };
    request.mockResolvedValueOnce({ message: "MSG-43", entry });

    await expect(callNextPatient("room-7", "RESULT_REVIEW")).resolves.toEqual({
      message: "MSG-43",
      entry,
    });
    expect(request).toHaveBeenCalledWith(
      "/api/v1/queue/rooms/room-7/call-next?stage=RESULT_REVIEW",
      { method: "POST" },
    );
  });

  it("gọi tiếp hàng khám mới gửi stage EXAM", async () => {
    request.mockResolvedValueOnce({
      message: "MSG-43",
      entry: { id: "e2", stage: "EXAM", status: "CALLED" },
    });

    await callNextPatient("room-7", "EXAM");
    expect(request).toHaveBeenCalledWith(
      "/api/v1/queue/rooms/room-7/call-next?stage=EXAM",
      { method: "POST" },
    );
  });

  it("đánh dấu vắng gửi POST /api/v1/queue/entries/{id}/absence", async () => {
    request.mockResolvedValueOnce({
      message: "MSG-44",
      entry: { id: "entry-9", stage: "EXAM", status: "ABSENT" },
    });

    await markQueueEntryAbsent("entry-9");
    expect(request).toHaveBeenCalledWith(
      "/api/v1/queue/entries/entry-9/absence",
      { method: "POST" },
    );
  });
});
