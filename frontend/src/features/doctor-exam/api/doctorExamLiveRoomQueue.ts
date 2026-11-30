import { apiRequest } from "@/lib/api/client";
import type {
  RoomCallResult,
  RoomQueueEntry,
  RoomQueueStage,
} from "../types/doctorExam";

// Hàng chờ phòng khám cho bác sĩ đang trực (UC32, DEFENSE-BUG-LIST R4-16 đến R4-19). Bác sĩ chỉ thao tác
// được trong phòng mà ca hiện tại gắn với; BE kiểm tra điều đó ở mọi lệnh dưới đây.

/**
 * Phòng bác sĩ đang trực, null khi ngoài ca hoặc ca chưa gắn phòng. Hỏi đúng khoảng [now, now+1s] mà BE
 * dùng để kiểm tra quyền gọi, để màn không hiện nút mà BE sẽ từ chối.
 */
export async function getCurrentRoomId(
  signal?: AbortSignal,
): Promise<string | null> {
  const now = Date.now();
  const query = new URLSearchParams({
    from: new Date(now).toISOString(),
    to: new Date(now + 1000).toISOString(),
  });
  const shifts = await apiRequest<{ items: { roomId: string | null }[] }>(
    `/api/v1/doctors/me/shifts?${query.toString()}`,
    { signal },
  );
  return shifts.items.find((shift) => shift.roomId)?.roomId ?? null;
}

/** Hàng của phòng hôm nay theo thứ tự hàng. EXAM là khám mới, RESULT_REVIEW là đọc kết quả. */
export function listRoomQueue(
  roomId: string,
  stage: RoomQueueStage,
  signal?: AbortSignal,
): Promise<RoomQueueEntry[]> {
  const query = new URLSearchParams({ stage });
  return apiRequest<RoomQueueEntry[]>(
    `/api/v1/queue/rooms/${encodeURIComponent(roomId)}?${query.toString()}`,
    { signal },
  );
}

/**
 * Gọi người đứng đầu hàng `stage` của phòng. Bác sĩ tự chọn hàng (khám mới hoặc đọc kết quả); BE luôn gọi
 * người đứng đầu hàng nên các lượt được gọi tuần tự. BE trả MSG-42 khi phòng đang có người được gọi hoặc
 * đang khám, MSG-41 khi hàng đó không còn ai chờ.
 */
export function callNextPatient(
  roomId: string,
  stage: RoomQueueStage,
): Promise<RoomCallResult> {
  const query = new URLSearchParams({ stage });
  return apiRequest<RoomCallResult>(
    `/api/v1/queue/rooms/${encodeURIComponent(roomId)}/call-next?${query.toString()}`,
    { method: "POST" },
  );
}
