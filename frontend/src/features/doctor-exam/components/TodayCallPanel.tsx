"use client";

import Link from "next/link";
import { DoorOpen, Megaphone, Stethoscope, UserX } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { doctorVisitHref } from "@/lib/routes/doctorRoutes";
import { getDoctorExamApi } from "../api/doctorExamApi";
import { useAsyncAction } from "../hooks/useAsyncAction";
import type { RoomBoard } from "../hooks/useDoctorRoomQueue";
import { doctorErrorMessage } from "../schema/doctorErrors";
import { callingLabel } from "../schema/todayPatientGroups";
import type { RoomQueueEntry, TodayPatient } from "../types/doctorExam";

// Thanh điều phối phòng khám của bác sĩ: 3 trạng thái rõ ràng (sẵn sàng gọi, đang gọi, đang khám)
// giúp bác sĩ mở lượt khám hoặc đánh dấu vắng ngay tại chỗ mà không cần tìm xuống bảng.

/** Số người đang chờ (WAITING) trong hàng gộp; chưa tải hàng thì 0. */
function countWaiting(entries: RoomQueueEntry[] | undefined): number {
  return entries?.filter((entry) => entry.status === "WAITING").length ?? 0;
}

export function TodayCallPanel({
  board,
  patients = [],
  error,
  onCalled,
  onMarkedAbsent,
}: {
  board: RoomBoard | undefined;
  patients?: readonly TodayPatient[];
  error: unknown;
  onCalled: (entry: RoomQueueEntry) => void;
  onMarkedAbsent?: () => void;
}) {
  const { pending, run } = useAsyncAction();
  if (!board && !error) return null;

  const roomId = board?.roomId ?? null;
  const waitingCount = countWaiting(board?.entries);
  const calling = board?.calling ?? null;
  const callingPatient = calling
    ? (patients.find((p) => p.visitId === calling.visitId) ?? null)
    : null;
  const inExamPatient = !calling
    ? (patients.find((p) => p.status === "IN_EXAMINATION" && p.visitId) ?? null)
    : null;
  const callDisabled =
    pending || waitingCount === 0 || Boolean(calling) || Boolean(inExamPatient);
  const currentPatient = calling ? callingPatient : inExamPatient;
  const currentVisitId = calling?.visitId ?? inExamPatient?.visitId;
  const currentQueueNumber = calling
    ? calling.queueNumber
    : inExamPatient?.queueNumber;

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
      className="mb-4 space-y-3 rounded-xl border border-primary/20 bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <DoorOpen aria-hidden className="size-4.5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold">Phòng trực</h2>
            {roomId ? (
              <p className="text-sm text-muted-foreground">
                {waitingCount === 0
                  ? "Hiện chưa có bệnh nhân nào đang chờ trong hàng phòng khám."
                  : `${waitingCount} lượt đang chờ trong phòng khám`}
              </p>
            ) : board ? (
              <p className="text-sm text-muted-foreground">
                Bạn không trực phòng khám nào lúc này nên chưa gọi được bệnh
                nhân.
              </p>
            ) : null}
          </div>
        </div>
        {roomId ? (
          <Button
            variant={currentVisitId ? "outline" : "default"}
            className="h-10"
            onClick={() => void callNext(roomId)}
            disabled={callDisabled}
          >
            <Megaphone aria-hidden />
            Gọi bệnh nhân tiếp theo ({waitingCount})
          </Button>
        ) : null}
      </div>

      {roomId && currentVisitId ? (
        <div className="@container rounded-xl border border-primary/25 bg-primary/5 p-3">
          <div className="flex flex-col gap-3 @3xl:flex-row @3xl:items-center @3xl:justify-between">
            <div aria-live="polite" className="flex min-w-0 items-start gap-3">
              {currentQueueNumber != null ? (
                <div className="flex min-w-14 shrink-0 flex-col items-center rounded-lg border border-primary/15 bg-card px-2 py-1.5 text-center">
                  <span className="text-xs text-muted-foreground">STT</span>
                  <span className="text-xl leading-tight font-semibold text-primary tabular-nums">
                    #{currentQueueNumber}
                  </span>
                </div>
              ) : null}
              <div className="min-w-0 space-y-1 wrap-anywhere">
                <StatusBadge tone="info">
                  {calling ? callingLabel(calling) : "Đang khám hiện tại"}
                </StatusBadge>
                <p className="text-base font-semibold">
                  {currentPatient?.patientName ??
                    (currentQueueNumber != null
                      ? `Lượt số ${currentQueueNumber}`
                      : "Bệnh nhân đang gọi")}
                </p>
                {currentPatient?.patientCode ? (
                  <p className="text-xs text-muted-foreground">
                    Mã bệnh nhân: {currentPatient.patientCode}
                  </p>
                ) : null}
                {currentPatient?.serviceName ? (
                  <p className="text-sm text-muted-foreground">
                    {currentPatient.serviceName}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-primary/15 pt-3 @3xl:shrink-0 @3xl:border-0 @3xl:pt-0">
              <Link
                href={doctorVisitHref(
                  currentVisitId,
                  calling?.stage === "RESULT_REVIEW"
                    ? "paraclinical"
                    : undefined,
                )}
                className={buttonVariants({ className: "h-10" })}
              >
                <Stethoscope aria-hidden />
                Mở lượt khám
              </Link>
              {calling ? (
                <Button
                  variant="outline"
                  className="h-10"
                  disabled={pending}
                  onClick={() => void markAbsent(calling.id)}
                >
                  <UserX aria-hidden />
                  Đánh dấu vắng
                </Button>
              ) : null}
            </div>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {calling
              ? "Hoàn tất tiếp nhận hoặc đánh dấu vắng lượt đang gọi trước khi gọi tiếp."
              : "Hoàn tất lượt đang khám hoặc chuyển chờ kết luận trước khi gọi tiếp."}
          </p>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {doctorErrorMessage(error)}
        </p>
      ) : null}
    </section>
  );
}
