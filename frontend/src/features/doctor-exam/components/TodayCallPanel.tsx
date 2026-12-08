"use client";

import { Megaphone, UserX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getDoctorExamApi } from "../api/doctorExamApi";
import { useAsyncAction } from "../hooks/useAsyncAction";
import type { RoomBoard } from "../hooks/useDoctorRoomQueue";
import { doctorErrorMessage } from "../schema/doctorErrors";
import { callingLabel } from "../schema/todayPatientGroups";
import type { RoomQueueEntry } from "../types/doctorExam";

// Một nút gọi duy nhất của bác sĩ đang trực: hệ thống tự gọi xen kẽ 1:1 giữa đọc kết quả (RESULT_REVIEW)
// và khám mới (EXAM). Khi đang gọi có thêm nút "Đánh dấu vắng". Lỗi MSG-42/MSG-41 hiện bằng toast.

/** Số người đang chờ (WAITING) trong hàng gộp; chưa tải hàng thì 0. */
function countWaiting(entries: RoomQueueEntry[] | undefined): number {
  return entries?.filter((entry) => entry.status === "WAITING").length ?? 0;
}

export function TodayCallPanel({
  board,
  error,
  onCalled,
  onMarkedAbsent,
}: {
  board: RoomBoard | undefined;
  error: unknown;
  onCalled: (entry: RoomQueueEntry) => void;
  onMarkedAbsent?: () => void;
}) {
  const { pending, run } = useAsyncAction();
  if (!board && !error) return null;

  const roomId = board?.roomId ?? null;
  const waitingCount = countWaiting(board?.entries);
  async function callNext(room: string) {
    const result = await run(() => getDoctorExamApi().callNextPatient(room));
    if (result) onCalled(result.entry);
  }
  async function markAbsent(entryId: string) {
    const api = getDoctorExamApi();
    if (!api.markQueueEntryAbsent) return;
    const result = await run(() => api.markQueueEntryAbsent!(entryId));
    if (result) {
      toast.success("Đã đánh dấu bệnh nhân vắng mặt.");
      onMarkedAbsent?.();
    }
  }

  return (
    <section
      aria-label="Gọi bệnh nhân"
      className="mb-4 space-y-2 rounded-lg border bg-card p-4"
    >
      {roomId ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            onClick={() => void callNext(roomId)}
            disabled={pending}
          >
            <Megaphone aria-hidden />
            Gọi bệnh nhân tiếp theo ({waitingCount})
          </Button>
          {board?.calling ? (
            <>
              <p aria-live="polite" className="text-sm font-medium">
                {callingLabel(board.calling)}
              </p>
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => void markAbsent(board.calling!.id)}
              >
                <UserX aria-hidden />
                Đánh dấu vắng
              </Button>
            </>
          ) : null}
        </div>
      ) : board ? (
        <p className="text-sm text-muted-foreground">
          Bạn không trực phòng khám nào lúc này nên chưa gọi được bệnh nhân.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {doctorErrorMessage(error)}
        </p>
      ) : null}
    </section>
  );
}
