"use client";

import type { ReactNode } from "react";
import { StatusBadge, type StatusTone } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/button";
import type { ExamQueueItem } from "@/lib/api/examQueueApi";
import {
  EXAM_QUEUE_STATUS_LABELS,
  EXAM_QUEUE_STATUS_TONE,
  type ExamQueueStatus,
} from "@/lib/domain/clinicVisit";
import type { RoomQueueEntry, RoomQueueStage } from "../api/receptionLiveApi";
import { splitRoomEntries } from "../schema/roomQueueModel";
import { DataTable } from "./ReceptionUi";

// Hàng của một phòng khám hôm nay gồm hai hàng: khám (chờ khám, chờ kết luận) và đọc kết quả (quay lại).
// Người đang phục vụ ở cả hai hàng gom một nhóm, kèm nhãn hàng. Nút theo trạng thái: Gọi tiếp (khi phòng
// trống, BE tự chọn hàng), Vắng (người đang được gọi), Đưa lại (người vắng). Người đang có mặt không có
// nút đổi vị trí (UC-33 chỉ áp cho người vắng).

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

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">
        {title}{" "}
        <span className="text-sm font-normal text-muted-foreground tabular-nums">
          ({count})
        </span>
      </h2>
      {children}
    </section>
  );
}

export function QueueRoomPanel({
  roomLabel,
  entries,
  itemOf,
  busy,
  onCallNext,
  onAbsent,
  onReturn,
  onTransferDoctor,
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
}) {
  const groups = splitRoomEntries(entries);
  const serving = groups.serving;
  const waiting = groups.waiting;
  const absent = groups.absent;
  const canCallNext = !busy && serving.length === 0 && waiting.length > 0;
  // Người đang được gọi (hoặc đang khám) để nói rõ số nào thuộc loại nào (UC-33 bước 4).
  const current =
    serving.find((entry) => entry.status === "CALLED") ?? serving[0];
  const nameOf = (entry: RoomQueueEntry) =>
    itemOf(entry.visitId)?.patientName ?? "—";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>
            {roomLabel} · đang phục vụ {serving.length} · đang chờ{" "}
            {waiting.length} · vắng {absent.length}
          </p>
          {current ? (
            <p className="font-medium text-foreground">
              {current.status === "CALLED" ? "Đang gọi" : "Đang phục vụ"}: Số{" "}
              {current.queueNumber ?? "—"} – {stageLabel(current.stage)}
            </p>
          ) : null}
        </div>
        <Button disabled={!canCallNext} onClick={onCallNext}>
          Gọi tiếp
        </Button>
      </div>

      <Section title="Đang phục vụ" count={serving.length}>
        <DataTable
          label={`Đang phục vụ ở ${roomLabel}`}
          headers={["Số", "Hàng", "Bệnh nhân", "Trạng thái", "Thao tác"]}
          empty="Chưa có ai được gọi hoặc đang khám."
          rows={serving.map((entry) => {
            const view = statusView(entry.status);
            return {
              id: entry.id,
              cells: [
                <span key="no" className="font-medium tabular-nums">
                  {entry.queueNumber ?? "—"}
                </span>,
                stageLabel(entry.stage),
                nameOf(entry),
                <StatusBadge key="st" tone={view.tone}>
                  {view.label}
                </StatusBadge>,
                entry.status === "CALLED" ? (
                  <Button
                    key="absent"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => onAbsent(entry)}
                  >
                    Vắng
                  </Button>
                ) : (
                  "—"
                ),
              ],
            };
          })}
        />
      </Section>

      <Section title="Hàng chờ khám & đọc kết quả" count={waiting.length}>
        <DataTable
          label={`Hàng chờ ở ${roomLabel}`}
          headers={
            onTransferDoctor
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
              ...(onTransferDoctor
                ? [
                    entry.stage === "EXAM" ? (
                      <Button
                        key="transfer"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => onTransferDoctor(entry)}
                      >
                        Đổi bác sĩ
                      </Button>
                    ) : (
                      "—"
                    ),
                  ]
                : []),
            ],
          }))}
        />
      </Section>

      {/* BR-29/UC-33: người vắng ở cả hai hàng cùng một danh sách; đưa lại theo hàng của chính mình. */}
      <Section title="Vắng mặt" count={absent.length}>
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
      </Section>

      <Section title="Chờ kết luận" count={groups.awaiting.length}>
        <DataTable
          label={`Chờ kết luận ở ${roomLabel}`}
          headers={["Số", "Bệnh nhân", "Trạng thái"]}
          empty="Không có lượt chờ kết luận."
          rows={groups.awaiting.map((entry) => {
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
      </Section>
    </div>
  );
}
