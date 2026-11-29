"use client";

import { Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getDoctorExamApi } from "../api/doctorExamApi";
import { useAsyncAction } from "../hooks/useAsyncAction";
import type { RoomBoard } from "../hooks/useDoctorRoomQueue";
import { doctorErrorMessage } from "../schema/doctorErrors";
import { callingLabel } from "../schema/todayPatientGroups";
import type { RoomQueueEntry } from "../types/doctorExam";

// Nút "Gọi bệnh nhân tiếp theo" của bác sĩ đang trực (UC32 bước 3–4). Không gửi stage: BE tự chọn hàng đọc
// kết quả trước, hết mới đến hàng khám mới. Lỗi MSG-42 (phòng đang bận) hoặc MSG-41 (không còn ai chờ) hiện
// bằng toast qua useAsyncAction.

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
  async function callNext(room: string) {
    const result = await run(() => getDoctorExamApi().callNextPatient(room));
    if (result) onCalled(result.entry);
  }

  return (
    <section
      aria-label="Gọi bệnh nhân"
      className="mb-4 space-y-2 rounded-lg border bg-card p-4"
    >
      {roomId ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void callNext(roomId)} disabled={pending}>
            <Megaphone aria-hidden />
            Gọi bệnh nhân tiếp theo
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
