"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Megaphone,
  RefreshCw,
  RotateCcw,
  UserX,
  Users,
} from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/admin/StatusBadge";
import { apiRequest } from "@/lib/api/client";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

const ENTRY_STATUS_META: Record<string, { label: string; tone: StatusTone }> = {
  WAITING: { label: "Đang chờ", tone: "neutral" },
  CALLED: { label: "Đã gọi", tone: "info" },
  IN_EXAMINATION: { label: "Đang thực hiện", tone: "info" },
  ABSENT: { label: "Vắng mặt", tone: "warning" },
};

type Room = { id: string; displayLabel: string; type: string; active: boolean };
type WorklistOrder = {
  orderId: string;
  orderCode: string;
  serviceName: string;
  status: string;
  paid: boolean;
};

export type ServiceRoomQueueEntry = {
  entryId: string;
  queueNumber: number | null;
  status: string;
  patient: { fullName: string | null };
  orders?: WorklistOrder[];
};

export function ServiceRoomQueue({
  role,
  onEntriesChange,
}: {
  role: "laboratory" | "reception";
  onEntriesChange?: (entries: ServiceRoomQueueEntry[]) => void;
}) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomId, setRoomId] = useState("");
  const [entries, setEntries] = useState<ServiceRoomQueueEntry[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [roomsLoaded, setRoomsLoaded] = useState(false);
  const [queueLoaded, setQueueLoaded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ items: Room[] }>("/api/v1/staff/rooms?size=100&active=true", {
      signal: controller.signal,
    })
      .then(({ items }) => {
        if (controller.signal.aborted) return;
        const available = items.filter(
          (room) =>
            room.active &&
            (role === "laboratory"
              ? room.type === "LABORATORY"
              : ["LABORATORY", "IMAGING"].includes(room.type)),
        );
        setRooms(available);
        setRoomId(available[0]?.id ?? "");
        setRoomsLoaded(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError("Không thể tải danh sách phòng.");
          setRoomsLoaded(true);
        }
      });
    return () => controller.abort();
  }, [role]);
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      if (!roomId) return;
      try {
        const result = await apiRequest<{ entries: ServiceRoomQueueEntry[] }>(
          `/api/v1/queue/rooms/${encodeURIComponent(roomId)}/service-worklist`,
          { signal },
        );
        if (!signal?.aborted) {
          setEntries(result.entries);
          onEntriesChange?.(result.entries);
          setError("");
          setQueueLoaded(true);
        }
      } catch {
        if (!signal?.aborted) {
          setEntries([]);
          onEntriesChange?.([]);
          setQueueLoaded(true);
          setError(
            "Không thể tải hàng đợi. Kiểm tra phân công phòng và thử lại.",
          );
        }
      }
    },
    [onEntriesChange, roomId],
  );
  useEffect(() => {
    const controller = new AbortController();
    const initial = window.setTimeout(() => void refresh(controller.signal), 0);
    const timer = window.setInterval(
      () => void refresh(controller.signal),
      15000,
    );
    return () => {
      controller.abort();
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [refresh]);
  async function action(path: `/api/v1/${string}`, body?: object) {
    setBusy(true);
    try {
      await apiRequest(path, {
        method: "POST",
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      await refresh();
    } catch {
      setError(
        "Không thể thực hiện thao tác. Hãy tải lại hàng đợi và thử lại.",
      );
    } finally {
      setBusy(false);
    }
  }
  const servingEntries = entries.filter(
    (entry) => entry.status === "CALLED" || entry.status === "IN_EXAMINATION",
  );
  const waitingEntries = entries.filter((entry) => entry.status === "WAITING");
  const absentEntries = entries.filter((entry) => entry.status === "ABSENT");
  const otherEntries = [...waitingEntries, ...absentEntries];
  const serving = servingEntries.length > 0;
  const activeRoom = rooms.find((room) => room.id === roomId) ?? null;

  return (
    <section
      aria-label="Hàng đợi dịch vụ"
      className="overflow-hidden rounded-xl border bg-card shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-semibold">Hàng đợi dịch vụ</h2>
            {rooms.length === 1 && activeRoom ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border bg-secondary px-2.5 py-0.5 text-xs font-medium text-foreground">
                <Building2 aria-hidden className="size-3.5 text-primary" />
                {activeRoom.displayLabel}
              </span>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            {role === "reception"
              ? "Xem người vắng và đưa bệnh nhân trở lại hàng sau người đang phục vụ."
              : "Gọi bệnh nhân theo thứ tự và ghi nhận vắng mặt khi chưa có mặt."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rooms.length > 1 ? (
            <label className="flex items-center gap-2 text-sm font-medium">
              <span className="sr-only">Phòng dịch vụ</span>
              <NativeSelect
                aria-label="Phòng dịch vụ"
                className="w-48"
                value={roomId}
                onChange={(event) => {
                  setEntries([]);
                  setQueueLoaded(false);
                  setRoomId(event.target.value);
                }}
              >
                {rooms.map((room) => (
                  <NativeSelectOption key={room.id} value={room.id}>
                    {room.displayLabel}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
          ) : null}

          {role === "laboratory" && (
            <Button
              disabled={
                busy || !roomId || serving || waitingEntries.length === 0
              }
              onClick={() =>
                void action(
                  `/api/v1/queue/rooms/${encodeURIComponent(roomId)}/call-next?stage=SERVICE`,
                )
              }
            >
              <Megaphone aria-hidden />
              Gọi tiếp
              {waitingEntries.length > 0 ? (
                <span className="tabular-nums">({waitingEntries.length})</span>
              ) : null}
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            disabled={!roomId || busy}
            onClick={() => void refresh()}
          >
            <RefreshCw aria-hidden className="size-4" />
            Làm mới hàng đợi
          </Button>
        </div>
      </div>

      <div className="space-y-4 p-5">
        {roomsLoaded && roomId && queueLoaded && !error ? (
          <div className="grid grid-cols-3 divide-x rounded-lg border bg-secondary/40 text-center sm:text-left">
            <div className="px-3 py-2.5 sm:px-4">
              <p className="text-xs text-muted-foreground">Đang phục vụ</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-primary">
                {servingEntries.length}
              </p>
            </div>
            <div className="px-3 py-2.5 sm:px-4">
              <p className="text-xs text-muted-foreground">Đang chờ</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">
                {waitingEntries.length}
              </p>
            </div>
            <div className="px-3 py-2.5 sm:px-4">
              <p className="text-xs text-muted-foreground">Vắng mặt</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-warning">
                {absentEntries.length}
              </p>
            </div>
          </div>
        ) : null}

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        {(!roomsLoaded || (!!roomId && !queueLoaded)) && !error ? (
          <p role="status" className="py-4 text-sm text-muted-foreground">
            Đang tải hàng đợi...
          </p>
        ) : !error && entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-8 text-center">
            <Users
              aria-hidden
              className="mb-2 size-6 text-muted-foreground/70"
            />
            <p className="text-sm font-medium">
              {roomId
                ? "Không có bệnh nhân trong hàng đợi."
                : "Không có phòng dịch vụ để hiển thị."}
            </p>
            {roomId ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Bệnh nhân sẽ tự động xuất hiện tại đây sau khi được điều phối vào
                phòng.
              </p>
            ) : null}
          </div>
        ) : entries.length > 0 ? (
          <div className="space-y-3">
            {servingEntries.map((entry) => {
              const meta = ENTRY_STATUS_META[entry.status] ?? {
                label: entry.status,
                tone: "neutral" as StatusTone,
              };
              const activeOrders = (entry.orders ?? []).filter(
                (order) => order.paid && order.status !== "CANCELLED",
              );
              return (
                <div
                  key={entry.entryId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground tabular-nums">
                      {entry.queueNumber ?? "—"}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-semibold">
                          {entry.patient.fullName ?? "—"}
                        </p>
                        <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                      </div>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Số {entry.queueNumber ?? "—"} · Đang phục vụ tại phòng
                      </p>
                    </div>
                  </div>
                  {role === "laboratory" && (
                    <div className="flex flex-wrap items-center gap-2">
                      {activeOrders.map((order) => (
                        <Link
                          key={order.orderId}
                          href={`/laboratory/orders/${encodeURIComponent(order.orderId)}?from=queue`}
                          className={buttonVariants({ size: "sm" })}
                        >
                          {activeOrders.length === 1
                            ? "Chi tiết chỉ định"
                            : `Chi tiết: ${order.serviceName}`}
                          <ArrowRight aria-hidden className="size-4" />
                        </Link>
                      ))}
                      {entry.status === "CALLED" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            void action(
                              `/api/v1/queue/entries/${encodeURIComponent(entry.entryId)}/absence`,
                            )
                          }
                        >
                          <UserX aria-hidden className="size-4" />
                          Đánh dấu vắng
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {otherEntries.length > 0 ? (
              <ul className="divide-y rounded-lg border">
                {otherEntries.map((entry) => {
                  const meta = ENTRY_STATUS_META[entry.status] ?? {
                    label: entry.status,
                    tone: "neutral" as StatusTone,
                  };
                  return (
                    <li
                      key={entry.entryId}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-sm font-semibold tabular-nums">
                          {entry.queueNumber ?? "—"}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {entry.patient.fullName ?? "—"}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            Số {entry.queueNumber ?? "—"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                        {role === "reception" && entry.status === "ABSENT" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              void action(
                                `/api/v1/queue/entries/${encodeURIComponent(entry.entryId)}/return`,
                                {
                                  reason:
                                    "Bệnh nhân quay lại sau khi vắng mặt",
                                },
                              )
                            }
                          >
                            <RotateCcw aria-hidden className="size-4" />
                            Đưa lại hàng
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
