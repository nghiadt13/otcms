"use client";

import { Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getDoctorExamApi } from "../api/doctorExamApi";
import { useAsyncAction } from "../hooks/useAsyncAction";
import type { RoomBoard } from "../hooks/useDoctorRoomQueue";
import { doctorErrorMessage } from "../schema/doctorErrors";
import { callingLabel } from "../schema/todayPatientGroups";
import type { RoomQueueEntry, RoomQueueStage } from "../types/doctorExam";

// Hai nút gọi của bác sĩ đang trực (UC32 bước 3–4): "Gọi khám mới" (hàng EXAM) và "Gọi đọc kết quả" (hàng
// RESULT_REVIEW). Bác sĩ tự chọn hàng; mỗi hàng gọi tuần tự theo thứ tự hàng, phòng chỉ phục vụ một người một
// lúc. Lỗi MSG-42 (phòng đang bận) hoặc MSG-41 (không còn ai chờ) hiện bằng toast qua useAsyncAction.

/** Số người đang chờ (WAITING) trong một hàng; chưa tải hàng thì 0. */
function countWaiting(entries: RoomQueueEntry[] | undefined): number {
  return entries?.filter((entry) => entry.status === "WAITING").length ?? 0;
}

export function TodayCallPanel({
  board,
  error,
  onCalled,
}: {
  board: RoomBoard | undefined;
  error: unknown;
  onCalled: (entry: RoomQueueEntry) => void;
}) {
  const { pending, run } = useAsyncAction();
  if (!board && !error) return null;

  const roomId = board?.roomId ?? null;
  const examWaiting = countWaiting(board?.examEntries);
  const reviewWaiting = countWaiting(board?.reviewEntries);
  async function callNext(room: string, stage: RoomQueueStage) {
    const result = await run(() =>
      getDoctorExamApi().callNextPatient(room, stage),
    );
    if (result) onCalled(result.entry);
  }

  return (
    <section
      aria-label="Gọi bệnh nhân"
      className="mb-4 space-y-2 rounded-lg border bg-card p-4"
    >
      {roomId ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            onClick={() => void callNext(roomId, "EXAM")}
            disabled={pending}
          >
            <Megaphone aria-hidden />
            Gọi khám mới ({examWaiting})
          </Button>
          <Button
            onClick={() => void callNext(roomId, "RESULT_REVIEW")}
            disabled={pending}
          >
            <Megaphone aria-hidden />
            Gọi đọc kết quả ({reviewWaiting})
          </Button>
          {board?.calling ? (
            <p aria-live="polite" className="text-sm font-medium">
              {callingLabel(board.calling)}
            </p>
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
