"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatAppMessage, messageFromError } from "@/lib/messages/appMessages";
import {
  listAssignedImagingUploadWork,
  startImagingAcquisition,
} from "../api/imagingIngestApi";
import {
  callNextService,
  getServiceWorklist,
  markServiceEntryAbsent,
  reportCannotPerform,
  type ServiceQueueStatus,
  type ServiceWorklistEntry,
} from "../api/imagingQueueApi";
import { listImagingRooms, type ImagingRoom } from "../api/imagingRoomApi";
import { Badge } from "./Badge";
import { Empty } from "./Empty";
import { Icon } from "./Icon";
import { PageHeading } from "./PageHeading";
import { Panel } from "./Panel";
import { PatientAvatar } from "./PatientAvatar";

const REFRESH_MS = 10_000;

const statusLabels: Record<ServiceQueueStatus, string> = {
  WAITING: "Đang chờ",
  CALLED: "Đã gọi",
  IN_EXAMINATION: "Đang thực hiện",
  ABSENT: "Vắng mặt",
};

const statusTones: Record<ServiceQueueStatus, string> = {
  WAITING: "neutral",
  CALLED: "blue",
  IN_EXAMINATION: "blue",
  ABSENT: "amber",
};

/** UC-46: hàng chờ thật của phòng chụp (stage SERVICE), thứ tự do hệ thống xếp theo giờ vào hàng. */
export function WorklistScreen() {
  const router = useRouter();
  const [rooms, setRooms] = useState<ImagingRoom[]>([]);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [entries, setEntries] = useState<ServiceWorklistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [startingOrderId, setStartingOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<"active" | "absent">("active");
  // One small reason form serves both "return to queue" and "cannot perform" (both need a written reason).
  const [returning, setReturning] = useState<{
    mode: "return" | "unable";
    id: string;
    reason: string;
  } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const [startKeys] = useState(() => new Map<string, string>());

  const refresh = useCallback(async (room: string) => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    try {
      const worklist = await getServiceWorklist(room, current.signal);
      if (!current.signal.aborted) {
        setEntries(worklist.entries);
        setError(null);
      }
    } catch (cause) {
      if (!current.signal.aborted) setError(messageFromError(cause));
    } finally {
      if (!current.signal.aborted) setLoading(false);
    }
  }, []);

  const loadRooms = useCallback(() => {
    let active = true;
    listImagingRooms()
      .then((items) => {
        if (!active) return;
        const usable = items.filter(
          (room) => room.availability === "Hoạt động",
        );
        setRooms(usable);
        setRoomId(usable[0]?.id ?? null);
        setError(null);
        if (usable.length === 0) setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(messageFromError(cause));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return loadRooms();
  }, [loadRooms]);

  useEffect(() => {
    if (!roomId) return;
    const room = roomId;
    queueMicrotask(() => void refresh(room));
    const timer = setInterval(() => void refresh(room), REFRESH_MS);
    return () => {
      clearInterval(timer);
      controller.current?.abort();
    };
  }, [roomId, refresh]);

  async function run(
    action: () => Promise<unknown>,
    success: string | null,
  ): Promise<boolean> {
    if (!roomId) return false;
    setBusy(true);
    setNotice(null);
    try {
      await action();
      if (success) setNotice(success);
      setError(null);
      await refresh(roomId);
      return true;
    } catch (cause) {
      setError(messageFromError(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleStartAcquisition(orderId: string) {
    setStartingOrderId(orderId);
    setError(null);
    setNotice(null);
    const key = startKeys.get(orderId) ?? crypto.randomUUID();
    startKeys.set(orderId, key);
    try {
      const page = await listAssignedImagingUploadWork(0, 100);
      const work = page.items.find((item) => item.requestId === orderId);
      if (!work) {
        router.push(`/imaging/orders/${encodeURIComponent(orderId)}`);
        return;
      }
      if (!work.attemptId) {
        await startImagingAcquisition(orderId, work.version, key);
      }
      router.push(`/imaging/orders/${encodeURIComponent(orderId)}/upload`);
    } catch (cause) {
      setError(messageFromError(cause));
      setStartingOrderId(null);
    }
  }

  const active = entries.filter((entry) => entry.status !== "ABSENT");
  const absent = entries.filter((entry) => entry.status === "ABSENT");
  const shown = tab === "active" ? active : absent;
  const room = rooms.find((item) => item.id === roomId);

  const retryLoad = () => {
    setError(null);
    setLoading(true);
    if (roomId) {
      void refresh(roomId);
    } else {
      loadRooms();
    }
  };

  return (
    <>
      <PageHeading title="Danh sách chờ chẩn đoán hình ảnh">
        <Button
          className="im-button"
          disabled={!roomId || busy}
          onClick={() =>
            roomId &&
            void run(() => callNextService(roomId), formatAppMessage("MSG-43"))
          }
        >
          <Icon name="user" />
          Gọi tiếp theo
        </Button>
      </PageHeading>
      {rooms.length > 1 && (
        <label className="im-small flex items-center gap-2">
          <span>Phòng</span>
          <NativeSelect
            aria-label="Chọn phòng"
            value={roomId ?? ""}
            onChange={(event) => {
              setLoading(true);
              setRoomId(event.target.value);
            }}
          >
            {rooms.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({item.code})
              </option>
            ))}
          </NativeSelect>
        </label>
      )}
      {room && (
        <div className="im-room-banner">
          <span className="im-room-icon">
            <Icon name="room" />
          </span>
          <div>
            <strong>
              {room.name} <span>{room.code}</span>
            </strong>
          </div>
          <Badge tone="green">Đang nhận bệnh nhân</Badge>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="im-form-error flex flex-wrap items-center justify-between gap-3"
        >
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={retryLoad}>
            Thử lại
          </Button>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      {!(error && entries.length === 0 && !loading) && (
        <Panel>
          <div className="border-b px-4 py-3">
            <Tabs
              value={tab}
              onValueChange={(next) => setTab(next as "active" | "absent")}
            >
              <TabsList aria-label="Nhóm hàng đợi">
                <TabsTrigger value="active">
                  Đang chờ & phục vụ{" "}
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs tabular-nums">
                    {active.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="absent">
                  Vắng mặt{" "}
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs tabular-nums">
                    {absent.length}
                  </span>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          {loading ? (
            <div
              className="space-y-3 p-5"
              role="status"
              aria-label="Đang tải hàng đợi"
            >
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : !error && shown.length === 0 ? (
            <Empty
              title={
                tab === "absent"
                  ? "Không có bệnh nhân vắng mặt"
                  : "Chưa có bệnh nhân đang chờ"
              }
              description="Bệnh nhân vào hàng ngay khi chỉ định được thanh toán."
            />
          ) : shown.length > 0 ? (
            <div className="im-table-scroll">
              <Table className="im-table im-worklist-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Số thứ tự</TableHead>
                    <TableHead>Bệnh nhân</TableHead>
                    <TableHead>Chỉ định tại phòng</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead>Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((entry) => (
                    <TableRow
                      key={entry.entryId}
                      className={
                        entry.status === "IN_EXAMINATION"
                          ? "im-row-serving"
                          : ""
                      }
                    >
                      <TableCell data-label="Số thứ tự">
                        <strong className="im-number-text">
                          {entry.queueNumber ?? "—"}
                        </strong>
                      </TableCell>
                      <TableCell data-label="Bệnh nhân">
                        <div className="im-patient-cell">
                          <PatientAvatar name={entry.patient.fullName ?? "?"} />
                          <div>
                            <strong>
                              {entry.patient.fullName ?? "Không rõ tên"}
                            </strong>
                            <small>
                              {entry.patient.age != null
                                ? `${entry.patient.age} tuổi`
                                : "—"}
                              {entry.patient.gender
                                ? ` · ${entry.patient.gender}`
                                : ""}
                            </small>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell data-label="Chỉ định tại phòng">
                        {entry.orders.map((order) => (
                          <div key={order.orderId}>
                            {order.paid ? (
                              <Link
                                className="im-order-line"
                                href={`/imaging/orders/${order.orderId}`}
                              >
                                {order.serviceName}
                              </Link>
                            ) : (
                              <span
                                className="im-order-line"
                                title={formatAppMessage("MSG-95")}
                              >
                                {order.serviceName}{" "}
                                <Badge tone="red">Chưa thanh toán</Badge>
                              </span>
                            )}
                            <small>
                              {order.orderCode}
                              {order.bodyArea ? ` · ${order.bodyArea}` : ""}
                              {order.instructions
                                ? ` · ${order.instructions}`
                                : ""}
                            </small>
                            {!order.paid && (
                              <small role="alert">
                                {formatAppMessage("MSG-95")}
                              </small>
                            )}
                          </div>
                        ))}
                      </TableCell>
                      <TableCell data-label="Trạng thái">
                        <Badge tone={statusTones[entry.status]}>
                          {statusLabels[entry.status]}
                        </Badge>
                      </TableCell>
                      <TableCell data-label="Thao tác">
                        <div className="flex items-center gap-2">
                          {(entry.status === "CALLED" ||
                            entry.status === "IN_EXAMINATION") &&
                            (() => {
                              const paidOrders = entry.orders.filter(
                                (order) =>
                                  order.paid && order.status !== "CANCELLED",
                              );
                              return paidOrders.map((order) =>
                                order.executionStatus === "IN_PROGRESS" ? (
                                  <Link
                                    key={order.orderId}
                                    className={buttonVariants({ size: "sm" })}
                                    href={`/imaging/orders/${encodeURIComponent(order.orderId)}/upload`}
                                  >
                                    {paidOrders.length > 1
                                      ? `Tải study: ${order.serviceName}`
                                      : "Tải study"}
                                  </Link>
                                ) : order.executionStatus === "PENDING" ||
                                  !order.executionStatus ? (
                                  <Button
                                    key={order.orderId}
                                    size="sm"
                                    disabled={busy || startingOrderId !== null}
                                    onClick={() =>
                                      void handleStartAcquisition(order.orderId)
                                    }
                                  >
                                    {startingOrderId === order.orderId
                                      ? "Đang bắt đầu…"
                                      : paidOrders.length > 1
                                        ? `Bắt đầu chụp: ${order.serviceName}`
                                        : "Bắt đầu chụp"}
                                  </Button>
                                ) : null,
                              );
                            })()}
                          {entry.status === "CALLED" && (
                            <DropdownMenu>
                              <DropdownMenuTrigger
                                render={
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="icon-sm"
                                    aria-label="Thao tác khác"
                                    disabled={busy || startingOrderId !== null}
                                  />
                                }
                              >
                                <MoreHorizontal
                                  aria-hidden
                                  className="size-4"
                                />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent
                                align="end"
                                className="w-auto min-w-44"
                              >
                                <DropdownMenuItem
                                  variant="destructive"
                                  disabled={busy || startingOrderId !== null}
                                  onClick={() =>
                                    void run(
                                      () =>
                                        markServiceEntryAbsent(entry.entryId),
                                      formatAppMessage("MSG-43"),
                                    )
                                  }
                                >
                                  Đánh dấu vắng
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  disabled={
                                    busy ||
                                    startingOrderId !== null ||
                                    entry.orders.length === 0
                                  }
                                  onClick={() =>
                                    setReturning({
                                      mode: "unable",
                                      id: entry.orders[0]?.orderId ?? "",
                                      reason: "",
                                    })
                                  }
                                >
                                  Không thực hiện được
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                          {entry.status === "ABSENT" && (
                            <span className="text-xs text-muted-foreground">
                              Liên hệ lễ tân để đưa lại hàng
                            </span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : null}
          {returning && (
            <form
              className="im-toolbar im-return-toolbar"
              onSubmit={(event) => {
                event.preventDefault();
                const target = returning;
                void run(
                  () => reportCannotPerform(target.id, target.reason),
                  formatAppMessage("MSG-43"),
                ).then((succeeded) => {
                  if (!succeeded) return;
                  setReturning(null);
                });
              }}
            >
              <label className="flex min-w-64 flex-1 flex-col gap-2 text-sm font-medium">
                {returning.mode === "unable"
                  ? "Lý do không thực hiện được"
                  : "Lý do đưa trở lại hàng"}
                <Input
                  aria-label={
                    returning.mode === "unable"
                      ? "Lý do không thực hiện được"
                      : "Lý do đưa trở lại hàng"
                  }
                  // Không thực hiện được khớp BE (@Size 2000); đưa trở lại hàng: 500 (BE chưa giới hạn).
                  maxLength={returning.mode === "unable" ? 2000 : 500}
                  placeholder="Nhập lý do"
                  value={returning.reason}
                  onChange={(event) =>
                    setReturning({ ...returning, reason: event.target.value })
                  }
                />
              </label>
              <div className="im-return-actions">
                <Button
                  type="submit"
                  size="lg"
                  disabled={busy || !returning.reason.trim()}
                >
                  Xác nhận
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="ghost"
                  onClick={() => setReturning(null)}
                >
                  Hủy
                </Button>
              </div>
            </form>
          )}
        </Panel>
      )}
      <p className="im-footnote">
        <Icon name="shield" size={16} />
        Thứ tự theo giờ vào hàng đợi. Chỉ định chưa thanh toán không được tiếp
        nhận.
      </p>
    </>
  );
}
