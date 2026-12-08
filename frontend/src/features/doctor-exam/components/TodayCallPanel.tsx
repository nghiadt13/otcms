"use client";

import Link from "next/link";
import { Megaphone, Stethoscope, UserX } from "lucide-react";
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
    ? patients.find((p) => p.visitId === calling.visitId) ?? null
    : null;
  const inExamPatient = !calling
    ? patients.find((p) => p.status === "IN_EXAMINATION" && p.visitId) ?? null
    : null;
  const callDisabled =
    pending || waitingCount === 0 || Boolean(calling) || Boolean(inExamPatient);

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
      className="mb-4 space-y-3 rounded-xl border bg-card p-4"
    >
      {roomId ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={() => void callNext(roomId)}
                disabled={callDisabled}
              >
                <Megaphone aria-hidden />
                Gọi bệnh nhân tiếp theo ({waitingCount})
              </Button>
              {calling ? (
                <p className="text-sm text-muted-foreground">
                  Hoàn tất tiếp nhận hoặc đánh dấu vắng lượt đang gọi trước khi
                  gọi tiếp.
                </p>
              ) : inExamPatient ? (
                <p className="text-sm text-muted-foreground">
                  Đang khám lượt hiện tại — hoàn tất hoặc chuyển chờ kết luận
                  trước khi gọi tiếp.
                </p>
              ) : waitingCount === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Hiện chưa có bệnh nhân nào đang chờ trong hàng phòng khám.
                </p>
              ) : null}
            </div>
          </div>

          {calling ? (
            <div
              aria-live="polite"
              className="flex flex-col gap-3 rounded-xl border border-primary/35 bg-primary/5 p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex min-w-14 shrink-0 flex-col items-center justify-center rounded-lg border border-primary/25 bg-card px-2.5 py-1.5 text-center">
                  <span className="text-[0.625rem] font-semibold tracking-wider text-muted-foreground uppercase">
                    STT
                  </span>
                  <span className="text-xl leading-tight font-bold text-primary tabular-nums">
                    #{calling.queueNumber}
                  </span>
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone="info">
                      {callingLabel(calling)}
                    </StatusBadge>
                    {callingPatient?.patientCode ? (
                      <span className="font-mono text-xs text-muted-foreground">
                        {callingPatient.patientCode}
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate text-base font-semibold">
                    {callingPatient?.patientName ?? `Lượt số ${calling.queueNumber}`}
                  </p>
                  {callingPatient?.serviceName ? (
                    <p className="truncate text-sm text-muted-foreground">
                      {callingPatient.serviceName}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                <Link
                  href={doctorVisitHref(
                    calling.visitId,
                    calling.stage === "RESULT_REVIEW"
                      ? "paraclinical"
                      : undefined,
                  )}
                  className={buttonVariants({ variant: "default" })}
                >
                  <Stethoscope aria-hidden />
                  Mở lượt khám
                </Link>
                <Button
                  variant="outline"
                  disabled={pending}
                  onClick={() => void markAbsent(calling.id)}
                >
                  <UserX aria-hidden />
                  Đánh dấu vắng
                </Button>
              </div>
            </div>
          ) : inExamPatient ? (
            <div className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-muted/40 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3.5">
                {inExamPatient.queueNumber != null ? (
                  <div className="flex min-w-14 shrink-0 flex-col items-center justify-center rounded-lg border bg-card px-2.5 py-1.5 text-center">
                    <span className="text-[0.625rem] font-semibold tracking-wider text-muted-foreground uppercase">
                      STT
                    </span>
                    <span className="text-xl leading-tight font-bold text-primary tabular-nums">
                      #{inExamPatient.queueNumber}
                    </span>
                  </div>
                ) : null}
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone="info">Đang khám hiện tại</StatusBadge>
                    {inExamPatient.patientCode ? (
                      <span className="font-mono text-xs text-muted-foreground">
                        {inExamPatient.patientCode}
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate text-base font-semibold">
                    {inExamPatient.patientName}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">
                    {inExamPatient.serviceName}
                  </p>
                </div>
              </div>
              <Link
                href={doctorVisitHref(inExamPatient.visitId!)}
                className={buttonVariants({ variant: "default" })}
              >
                <Stethoscope aria-hidden />
                Mở lượt khám
              </Link>
            </div>
          ) : null}
        </>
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
