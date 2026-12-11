"use client";

import { Building2, FlaskConical } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
} from "react";
import { PageHeader } from "@/components/PageHeader";
import { RefreshButton } from "@/components/RefreshButton";
import { ServiceRoomQueue } from "@/components/ServiceRoomQueue";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  listReceptionExamQueue,
  type ExamQueueItem,
} from "@/lib/api/examQueueApi";
import {
  EXAM_QUEUE_STATUS_LABELS,
  EXAM_QUEUE_STATUS_TONE,
} from "@/lib/domain/clinicVisit";
import { messageFromError } from "@/lib/messages/appMessages";
import { notifyError, notifySuccess } from "@/lib/messages/notify";
import {
  callNextInRoom,
  listRoomQueue,
  markQueueEntryAbsent,
  type RoomQueueEntry,
} from "../api/receptionLiveApi";
import {
  itemsByVisit,
  roomOptionsOf,
  splitRoomEntries,
} from "../schema/roomQueueModel";
import { AttendingDoctorTransferDialog } from "./AttendingDoctorTransferDialog";
import { QueueReturnDialog } from "./QueueReturnDialog";
import { QueueRoomPanel } from "./QueueRoomPanel";
import { WalkInFeeStep } from "./WalkInFeeStep";
import { DataLoading, DataTable } from "./ReceptionUi";

const REFRESH_MS = 15_000;

/**
 * Hàng chờ khám hôm nay theo phòng (UC-32, UC-33): gọi người kế, đánh vắng, đưa người vắng quay lại.
 * Mỗi phòng có hai hàng: khám và đọc kết quả; Gọi tiếp để BE chọn hàng. Lượt chờ thu phí nằm riêng để
 * lễ tân thu tiếp. Thứ tự hàng và trạng thái lấy từ BE.
 */
export type QueueRescheduleDialogProps = {
  appointmentId: string;
  currentDoctorId?: string | null;
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
};

export function QueueScreen({
  RescheduleDialog,
}: {
  RescheduleDialog?: ComponentType<QueueRescheduleDialogProps>;
} = {}) {
  const [items, setItems] = useState<ExamQueueItem[]>([]);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [transferring, setTransferring] = useState<RoomQueueEntry | null>(null);
  const [rescheduling, setRescheduling] = useState<{
    appointmentId: string;
    doctorProfileId: string | null;
  } | null>(null);
  const [entries, setEntries] = useState<RoomQueueEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState<ExamQueueItem | null>(null);
  const [returning, setReturning] = useState<RoomQueueEntry | null>(null);
  const [areaTab, setAreaTab] = useState<"EXAM" | "SERVICE">("EXAM");
  const mounted = useRef(false);
  // Phòng đang chọn (đọc được trong bộ hẹn giờ) và số thứ tự yêu cầu: chỉ kết quả của yêu cầu mới nhất được hiện.
  const selectedRoom = useRef<string | null>(null);
  const latestRequest = useRef(0);

  const load = useCallback(async (wantedRoom?: string) => {
    const request = ++latestRequest.current;
    setLoading(true);
    try {
      const page = await listReceptionExamQueue();
      const rooms = roomOptionsOf(page.items);
      const wanted = wantedRoom ?? selectedRoom.current;
      const next = rooms.some((room) => room.id === wanted)
        ? wanted
        : (rooms[0]?.id ?? null);
      const rows: RoomQueueEntry[] = next ? await listRoomQueue(next) : [];
      if (!mounted.current || request !== latestRequest.current) return;
      selectedRoom.current = next;
      setItems(page.items);
      setRoomId(next);
      setEntries(rows);
      setError("");
    } catch (cause) {
      if (mounted.current && request === latestRequest.current)
        setError(messageFromError(cause));
    } finally {
      if (mounted.current && request === latestRequest.current) {
        setLoaded(true);
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const initialLoad = window.setTimeout(() => void load(), 0);
    const interval = window.setInterval(() => void load(), REFRESH_MS);
    return () => {
      mounted.current = false;
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [load]);

  // Một thao tác gọi/vắng tại một lúc; xong thì tải lại hàng dù thành công hay lỗi (lỗi có thể do hàng đã đổi).
  async function runRoomAction(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      notifySuccess("MSG-43");
    } catch (cause) {
      notifyError(cause);
    } finally {
      if (mounted.current) setBusy(false);
    }
    await load();
  }

  const rooms = roomOptionsOf(items);
  const byVisit = itemsByVisit(items);
  const itemOf = (visitId: string) => byVisit.get(visitId);
  const awaitingPayment = items.filter(
    (item) => item.examStatus === "PENDING_PAYMENT",
  );
  const unassigned = items.filter(
    (item) => !item.roomId && item.examStatus !== "PENDING_PAYMENT",
  );
  // Người vắng quay lại đúng hàng của mình (UC-33): chỗ chèn chỉ gồm người đang chờ trong cùng hàng.
  const waitingIn = (stage: RoomQueueEntry["stage"]) =>
    splitRoomEntries(entries.filter((entry) => entry.stage === stage)).waiting;

  return (
    <>
      <PageHeader
        title="Hàng chờ khám"
        description="Chọn phòng để gọi bệnh nhân kế tiếp, đánh dấu vắng hoặc đưa người vắng quay lại hàng. Danh sách tự làm mới mỗi 15 giây."
        actions={
          areaTab === "EXAM" ? (
            <RefreshButton loading={loading} onClick={() => void load()} />
          ) : null
        }
      />
      <div
        role="tablist"
        aria-label="Khu vực hàng đợi"
        className="mb-6 inline-flex rounded-xl border bg-muted/50 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={areaTab === "EXAM"}
          onClick={() => setAreaTab("EXAM")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors",
            areaTab === "EXAM"
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Building2 aria-hidden className="size-4" />
          Phòng khám
          {rooms.length > 0 ? (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary tabular-nums">
              {rooms.length}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={areaTab === "SERVICE"}
          onClick={() => setAreaTab("SERVICE")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors",
            areaTab === "SERVICE"
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <FlaskConical aria-hidden className="size-4" />
          Phòng dịch vụ (CLS)
        </button>
      </div>

      {areaTab === "SERVICE" ? (
        <ServiceRoomQueue role="reception" />
      ) : (
        <>
          {error && (
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
              <Button variant="outline" onClick={() => void load()}>
                Thử lại
              </Button>
            </div>
          )}
          {!loaded ? (
            <DataLoading />
          ) : items.length === 0 ? (
            <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
              Chưa có bệnh nhân trong hàng chờ hôm nay. Bệnh nhân có lịch hẹn
              được đưa vào hàng chờ khi tiếp nhận; khách đến trực tiếp thì tạo
              lượt khám ở mục Tiếp nhận bệnh nhân.
            </p>
          ) : (
            <div className="space-y-6">
              {awaitingPayment.length > 0 && (
                <section className="space-y-3">
                  <h2 className="text-lg font-semibold">Chờ thu phí</h2>
                  <DataTable
                    label="Lượt chờ thu phí"
                    headers={["Bệnh nhân", "Bác sĩ", "Thao tác"]}
                    empty="Không có lượt chờ thu phí."
                    rows={awaitingPayment.map((item) => ({
                      id: item.visitId,
                      cells: [
                        item.patientName,
                        item.doctorName,
                        item.serviceId ? (
                          <Button
                            key="pay"
                            variant="outline"
                            onClick={() => setPaying(item)}
                          >
                            Thu phí
                          </Button>
                        ) : (
                          "Chưa có dịch vụ"
                        ),
                      ],
                    }))}
                  />
                </section>
              )}

              {rooms.length > 0 && roomId ? (
                <section className="space-y-5">
                  <div
                    role="group"
                    aria-label="Chọn phòng khám"
                    className="flex flex-wrap gap-2"
                  >
                    {rooms.map((room) => {
                      const roomItems = items.filter(
                        (item) => item.roomId === room.id,
                      );
                      const waitingCount = roomItems.filter(
                        (item) => item.examStatus === "WAITING",
                      ).length;
                      const absentCount = roomItems.filter(
                        (item) => item.examStatus === "ABSENT",
                      ).length;
                      const selected = room.id === roomId;
                      return (
                        <button
                          key={room.id}
                          type="button"
                          disabled={busy}
                          aria-pressed={selected}
                          onClick={() => void load(room.id)}
                          className={cn(
                            "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors",
                            selected
                              ? "border-primary bg-primary/5 font-semibold text-foreground shadow-xs"
                              : "bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
                          )}
                        >
                          <span>{room.label}</span>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium tabular-nums">
                            <span className="rounded-md bg-muted px-1.5 py-0.5 text-foreground">
                              Chờ {waitingCount}
                            </span>
                            {absentCount > 0 ? (
                              <span className="rounded-md bg-coral-soft px-1.5 py-0.5 text-coral-strong">
                                Vắng {absentCount}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <QueueRoomPanel
                    roomLabel={
                      rooms.find((room) => room.id === roomId)?.label ?? ""
                    }
                    entries={entries}
                    itemOf={itemOf}
                    busy={busy}
                    onCallNext={() =>
                      void runRoomAction(() => callNextInRoom(roomId))
                    }
                    onAbsent={(entry) =>
                      void runRoomAction(() => markQueueEntryAbsent(entry.id))
                    }
                    onReturn={setReturning}
                    onTransferDoctor={setTransferring}
                    onRescheduleAppointment={
                      RescheduleDialog
                        ? (entry) => {
                            const item = itemOf(entry.visitId);
                            if (!item?.appointmentId) return;
                            setRescheduling({
                              appointmentId: item.appointmentId,
                              doctorProfileId: item.doctorProfileId ?? null,
                            });
                          }
                        : undefined
                    }
                  />
                </section>
              ) : null}

              {unassigned.length > 0 && (
                <section className="space-y-3">
                  <h2 className="text-lg font-semibold">Chưa có phòng</h2>
                  <DataTable
                    label="Lượt chưa có phòng"
                    headers={["Số", "Bệnh nhân", "Trạng thái"]}
                    empty="Không có lượt chưa có phòng."
                    rows={unassigned.map((item) => ({
                      id: item.visitId,
                      cells: [
                        item.queueNumber ?? "—",
                        item.patientName,
                        <StatusBadge
                          key="status"
                          tone={EXAM_QUEUE_STATUS_TONE[item.examStatus]}
                        >
                          {EXAM_QUEUE_STATUS_LABELS[item.examStatus]}
                        </StatusBadge>,
                      ],
                    }))}
                  />
                </section>
              )}
            </div>
          )}
        </>
      )}
      {paying?.serviceId && (
        <WalkInFeeStep
          visitId={paying.visitId}
          serviceId={paying.serviceId}
          onClose={() => setPaying(null)}
          onQueued={() => {
            setPaying(null);
            void load();
          }}
        />
      )}
      {transferring && (
        <AttendingDoctorTransferDialog
          visitId={transferring.visitId}
          patientName={itemOf(transferring.visitId)?.patientName ?? "—"}
          currentDoctorProfileId={
            itemOf(transferring.visitId)?.doctorProfileId ?? ""
          }
          onClose={() => setTransferring(null)}
          onSaved={() => {
            setTransferring(null);
            void load();
          }}
          onFailed={() => void load()}
        />
      )}
      {returning && roomId && (
        <QueueReturnDialog
          entry={returning}
          waiting={waitingIn(returning.stage)}
          nameOf={(entry) => itemOf(entry.visitId)?.patientName ?? "—"}
          onClose={() => setReturning(null)}
          onSaved={() => {
            setReturning(null);
            void load();
          }}
          onFailed={() => void load()}
        />
      )}
      {rescheduling && RescheduleDialog && (
        <RescheduleDialog
          appointmentId={rescheduling.appointmentId}
          currentDoctorId={rescheduling.doctorProfileId}
          open
          onClose={() => setRescheduling(null)}
          onChanged={() => {
            setRescheduling(null);
            void load();
          }}
        />
      )}
    </>
  );
}
