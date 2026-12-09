"use client";

import { useState } from "react";
import { Megaphone, UserX } from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/button";
import type { ExamQueueItem } from "@/lib/api/examQueueApi";
import {
  EXAM_QUEUE_STATUS_LABELS,
  EXAM_QUEUE_STATUS_TONE,
  type ExamQueueStatus,
} from "@/lib/domain/clinicVisit";
import { cn } from "@/lib/utils";
import type { RoomQueueEntry, RoomQueueStage } from "../api/receptionLiveApi";
import { splitRoomEntries } from "../schema/roomQueueModel";
import { DataTable } from "./ReceptionUi";

// Hàng của một phòng khám hôm nay gồm hai hàng: khám (chờ khám, chờ kết luận) và đọc kết quả (quay lại).
// Đang phục vụ được ghim cố định ở thẻ Spotlight phía trên cùng nút Gọi tiếp / Vắng; bên dưới dùng
// sub-tabs (Hàng chờ, Vắng mặt, Chờ kết luận) để mỗi lúc chỉ hiện 1 bảng gọn gàng.

const SOURCE_LABELS: Record<ExamQueueItem["source"], string> = {
  SCHEDULED: "Lịch hẹn",
  WALK_IN: "Trực tiếp",
};

function sourceLabel(source: ExamQueueItem["source"] | undefined) {
  return source ? SOURCE_LABELS[source] : "—";
}

/** Nhãn hàng cạnh số: "Khám" hoặc "Đọc KQ". Số của hai hàng là hai dãy riêng (R4-18). */
function stageLabel(stage: RoomQueueStage) {
  return stage === "RESULT_REVIEW" ? "Đọc KQ" : "Khám";
}

function statusView(status: string): { label: string; tone: StatusTone } {
  if (status in EXAM_QUEUE_STATUS_LABELS) {
    const key = status as ExamQueueStatus;
    return {
      label: EXAM_QUEUE_STATUS_LABELS[key],
      tone: EXAM_QUEUE_STATUS_TONE[key],
    };
  }
  return { label: status, tone: "neutral" };
}

type RoomQueueTab = "WAITING" | "ABSENT" | "AWAITING";

export function QueueRoomPanel({
  roomLabel,
  entries,
  itemOf,
  busy,
  onCallNext,
  onAbsent,
  onReturn,
  onTransferDoctor,
  onRescheduleAppointment,
}: {
  roomLabel: string;
  /** Hàng chờ gộp 1:1 (EXAM + RESULT_REVIEW) của phòng theo đúng thứ tự gọi. */
  entries: RoomQueueEntry[];
  itemOf: (visitId: string) => ExamQueueItem | undefined;
  busy: boolean;
  onCallNext: () => void;
  onAbsent: (entry: RoomQueueEntry) => void;
  onReturn: (entry: RoomQueueEntry) => void;
  /** Đổi bác sĩ phụ trách cho người đang chờ khám (UC-30). Không truyền thì không hiện nút. */
  onTransferDoctor?: (entry: RoomQueueEntry) => void;
  /** Dời lịch hẹn sang ngày/giờ khác khi chưa có chỉ định CLS. Không áp dụng cho đọc KQ hoặc vãng lai. */
  onRescheduleAppointment?: (entry: RoomQueueEntry) => void;
}) {
  const [tab, setTab] = useState<RoomQueueTab>("WAITING");
  const groups = splitRoomEntries(entries);
  const serving = groups.serving;
  const waiting = groups.waiting;
  const absent = groups.absent;
  const awaiting = groups.awaiting;
  const canCallNext = !busy && serving.length === 0 && waiting.length > 0;
  // Người đang được gọi (hoặc đang khám) để nói rõ số nào thuộc loại nào (UC-33 bước 4).
  const current =
    serving.find((entry) => entry.status === "CALLED") ?? serving[0];
  const nameOf = (entry: RoomQueueEntry) =>
    itemOf(entry.visitId)?.patientName ?? "—";
  const canReschedule = (entry: RoomQueueEntry) => {
    if (!onRescheduleAppointment || entry.stage !== "EXAM") return false;
    const item = itemOf(entry.visitId);
    return item?.source === "SCHEDULED" && Boolean(item.appointmentId);
  };

  return (
    <div className="space-y-5">
      <section
        aria-label={`Đang phục vụ ở ${roomLabel}`}
        className={cn(
          "rounded-xl border p-4",
          current ? "border-primary/35 bg-primary/5" : "bg-card",
        )}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          {current ? (
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex min-w-16 shrink-0 flex-col items-center justify-center rounded-lg border border-primary/25 bg-card px-3 py-2 text-center">
                <span className="text-[0.625rem] font-semibold tracking-wider text-muted-foreground uppercase">
                  {stageLabel(current.stage)}
                </span>
                <span className="text-2xl leading-tight font-bold text-primary tabular-nums">
                  #{current.queueNumber ?? "—"}
                </span>
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={statusView(current.status).tone}>
                    {statusView(current.status).label}
                  </StatusBadge>
                  <span className="text-xs font-medium text-muted-foreground">
                    {current.status === "CALLED" ? "Đang gọi" : "Đang phục vụ"}
                    : Số {current.queueNumber ?? "—"} –{" "}
                    {stageLabel(current.stage)}
                  </span>
                </div>
                <p className="truncate text-base font-semibold text-foreground">
                  {nameOf(current)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {roomLabel} · đang phục vụ {serving.length} · đang chờ{" "}
                  {waiting.length} · vắng {absent.length}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                {roomLabel} đang trống — sẵn sàng gọi lượt tiếp theo.
              </p>
              <p className="text-xs text-muted-foreground">
                Đang chờ {waiting.length} · vắng {absent.length} · chờ kết luận{" "}
                {awaiting.length}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {current && canReschedule(current) ? (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => onRescheduleAppointment?.(current)}
              >
                Dời lịch
              </Button>
            ) : null}
            {current?.status === "CALLED" ? (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => onAbsent(current)}
              >
                <UserX aria-hidden />
                Vắng
              </Button>
            ) : null}
            <Button disabled={!canCallNext} onClick={onCallNext}>
              <Megaphone aria-hidden />
              Gọi tiếp
            </Button>
          </div>
        </div>
      </section>

      <div
        role="tablist"
        aria-label="Nhóm danh sách trong phòng"
        className="flex flex-wrap gap-2 border-b pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "WAITING"}
          onClick={() => setTab("WAITING")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors",
            tab === "WAITING"
              ? "border-primary bg-primary/10 text-primary"
              : "bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          Hàng chờ khám & đọc kết quả
          <span className="rounded-full bg-background/80 px-2 py-0.5 text-xs font-semibold tabular-nums">
            {waiting.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "ABSENT"}
          onClick={() => setTab("ABSENT")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors",
            tab === "ABSENT"
              ? "border-primary bg-primary/10 text-primary"
              : "bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          Vắng mặt
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
              absent.length > 0
                ? "bg-coral-soft text-coral-strong"
                : "bg-background/80 text-muted-foreground",
            )}
          >
            {absent.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "AWAITING"}
          onClick={() => setTab("AWAITING")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors",
            tab === "AWAITING"
              ? "border-primary bg-primary/10 text-primary"
              : "bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          Chờ kết luận
          <span className="rounded-full bg-background/80 px-2 py-0.5 text-xs font-semibold tabular-nums">
            {awaiting.length}
          </span>
        </button>
      </div>

      {tab === "WAITING" ? (
        <DataTable
          label={`Hàng chờ ở ${roomLabel}`}
          headers={
            onTransferDoctor || onRescheduleAppointment
              ? ["Thứ tự", "Số", "Loại", "Bệnh nhân", "Nguồn", "Thao tác"]
              : ["Thứ tự", "Số", "Loại", "Bệnh nhân", "Nguồn"]
          }
          empty="Không có bệnh nhân đang chờ."
          rows={waiting.map((entry, index) => ({
            id: entry.id,
            cells: [
              index + 1,
              <span key="no" className="tabular-nums">
                {entry.queueNumber ?? "—"}
              </span>,
              <StatusBadge
                key="stage"
                tone={entry.stage === "RESULT_REVIEW" ? "info" : "neutral"}
              >
                {entry.stage === "RESULT_REVIEW" ? "Đọc kết quả" : "Khám mới"}
              </StatusBadge>,
              nameOf(entry),
              sourceLabel(itemOf(entry.visitId)?.source),
              ...(onTransferDoctor || onRescheduleAppointment
                ? [
                    entry.stage === "EXAM" ? (
                      <div key="actions" className="flex flex-wrap gap-1.5">
                        {onTransferDoctor ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => onTransferDoctor(entry)}
                          >
                            Đổi bác sĩ
                          </Button>
                        ) : null}
                        {canReschedule(entry) ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => onRescheduleAppointment?.(entry)}
                          >
                            Dời lịch
                          </Button>
                        ) : null}
                      </div>
                    ) : (
                      "—"
                    ),
                  ]
                : []),
            ],
          }))}
        />
      ) : tab === "ABSENT" ? (
        /* BR-29/UC-33: người vắng ở cả hai hàng cùng một danh sách; đưa lại theo hàng của chính mình. */
        <DataTable
          label={`Vắng mặt ở ${roomLabel}`}
          headers={["Số", "Hàng", "Bệnh nhân", "Thao tác"]}
          empty="Không có bệnh nhân vắng."
          rows={absent.map((entry) => ({
            id: entry.id,
            cells: [
              <span key="no" className="font-medium tabular-nums">
                {entry.queueNumber ?? "—"}
              </span>,
              stageLabel(entry.stage),
              nameOf(entry),
              <Button
                key="return"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => onReturn(entry)}
              >
                Đưa lại
              </Button>,
            ],
          }))}
        />
      ) : (
        <DataTable
          label={`Chờ kết luận ở ${roomLabel}`}
          headers={["Số", "Bệnh nhân", "Trạng thái"]}
          empty="Không có lượt chờ kết luận."
          rows={awaiting.map((entry) => {
            const view = statusView(entry.status);
            return {
              id: entry.id,
              cells: [
                entry.queueNumber ?? "—",
                nameOf(entry),
                <StatusBadge key="st" tone={view.tone}>
                  {view.label}
                </StatusBadge>,
              ],
            };
          })}
        />
      )}
    </div>
  );
}
