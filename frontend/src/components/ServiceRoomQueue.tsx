"use client";

import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

type Room = { id: string; displayLabel: string; type: string; active: boolean };
type Entry = {
  entryId: string;
  queueNumber: number | null;
  status: string;
  patient: { fullName: string | null };
};

export function ServiceRoomQueue({
  role,
}: {
  role: "laboratory" | "reception";
}) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomId, setRoomId] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [roomsLoaded, setRoomsLoaded] = useState(false);
  const [queueLoaded, setQueueLoaded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ items: Room[] }>("/api/v1/staff/rooms", {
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
        const result = await apiRequest<{ entries: Entry[] }>(
          `/api/v1/queue/rooms/${encodeURIComponent(roomId)}/service-worklist`,
          { signal },
        );
        if (!signal?.aborted) {
          setEntries(result.entries);
          setError("");
          setQueueLoaded(true);
        }
      } catch {
        if (!signal?.aborted) {
          setEntries([]);
          setQueueLoaded(true);
          setError(
            "Không thể tải hàng đợi. Kiểm tra phân công phòng và thử lại.",
          );
        }
      }
    },
    [roomId],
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
  const serving = entries.some(
    (entry) => entry.status === "CALLED" || entry.status === "IN_EXAMINATION",
  );
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Hàng đợi dịch vụ</h2>
          <p className="text-sm text-muted-foreground">
            {role === "reception"
              ? "Xem người vắng và đưa bệnh nhân trở lại hàng sau người đang phục vụ."
              : "Gọi bệnh nhân và ghi nhận vắng mặt khi bệnh nhân không có mặt."}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={!roomId || busy}
          onClick={() => void refresh()}
        >
          Làm mới hàng đợi
        </Button>
      </div>
      <label className="block max-w-sm space-y-1.5 text-sm font-medium">
        <span>Phòng dịch vụ</span>
        <NativeSelect
          className="w-full"
          value={roomId}
          onChange={(event) => {
            setEntries([]);
            setQueueLoaded(false);
            setRoomId(event.target.value);
          }}
        >
          {!rooms.length && (
            <NativeSelectOption value="">
              {roomsLoaded ? "Không có phòng" : "Đang tải phòng..."}
            </NativeSelectOption>
          )}
          {rooms.map((room) => (
            <NativeSelectOption key={room.id} value={room.id}>
              {room.displayLabel}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {role === "laboratory" && (
        <Button
          disabled={
            busy ||
            !roomId ||
            serving ||
            !entries.some((entry) => entry.status === "WAITING")
          }
          onClick={() =>
            void action(
              `/api/v1/queue/rooms/${encodeURIComponent(roomId)}/call-next?stage=SERVICE`,
            )
          }
        >
          Gọi tiếp
        </Button>
      )}
      {(!roomsLoaded || (!!roomId && !queueLoaded)) && !error ? (
        <p role="status" className="text-sm text-muted-foreground">
          Đang tải hàng đợi...
        </p>
      ) : !error && entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {roomId
            ? "Không có bệnh nhân trong hàng đợi."
            : "Không có phòng dịch vụ để hiển thị."}
        </p>
      ) : entries.length > 0 ? (
        <ul className="space-y-2">
          {entries.map((entry) => (
            <li
              key={entry.entryId}
              className="flex flex-wrap items-center gap-3"
            >
              <span>
                Số {entry.queueNumber ?? "—"} · {entry.patient.fullName ?? "—"}{" "}
                ·{" "}
                {(
                  {
                    WAITING: "Đang chờ",
                    CALLED: "Đã gọi",
                    IN_EXAMINATION: "Đang thực hiện",
                    ABSENT: "Vắng mặt",
                  } as Record<string, string>
                )[entry.status] ?? entry.status}
              </span>
              {role === "laboratory" && entry.status === "CALLED" && (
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
                  Đánh dấu vắng
                </Button>
              )}
              {role === "reception" && entry.status === "ABSENT" && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void action(
                      `/api/v1/queue/entries/${encodeURIComponent(entry.entryId)}/return`,
                      { reason: "Bệnh nhân quay lại sau khi vắng mặt" },
                    )
                  }
                >
                  Đưa lại hàng
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
