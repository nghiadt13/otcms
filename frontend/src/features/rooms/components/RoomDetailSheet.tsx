"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ROOM_TYPE_LABELS } from "@/lib/domain/clinicCategories";
import { getRoom } from "../api/roomApi";
import { notifyRoomError } from "../roomMessages";
import { ROOM_STATUS_LABELS, type Room } from "../types/room";

type RoomDetailSheetProps = {
  /** null = đóng. */
  roomId: string | null;
  /** Đổi giá trị để tải lại chi tiết (sau khi đổi trạng thái). */
  refreshToken: number;
  onClose: () => void;
  /** Tải chi tiết lỗi (kể cả 404): đóng Sheet; cha tải lại danh sách. */
  onLoadFailed: () => void;
  onRequestStatusChange: (room: Room) => void;
};

export function RoomDetailSheet({
  roomId,
  refreshToken,
  onClose,
  onLoadFailed,
  onRequestStatusChange,
}: RoomDetailSheetProps) {
  const [loaded, setLoaded] = useState<Room | null>(null);

  useEffect(() => {
    if (!roomId) return;
    const controller = new AbortController();
    getRoom(roomId, controller.signal)
      .then((room) => {
        if (!controller.signal.aborted) setLoaded(room);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        notifyRoomError(err);
        onLoadFailed();
      });
    return () => controller.abort();
  }, [roomId, refreshToken, onLoadFailed]);

  // Bản ghi cũ của phòng khác không được hiện khi mở phòng mới.
  const room = loaded && loaded.id === roomId ? loaded : null;
  const toSuspended = room?.status === "AVAILABLE";

  return (
    <Sheet open={roomId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-hidden sm:max-w-lg">
        <SheetHeader className="shrink-0 border-b px-5 py-5 pr-12">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <SheetTitle className="text-lg">
                {room ? room.name : "Chi tiết phòng"}
              </SheetTitle>
              <SheetDescription>
                Thông tin phòng và dịch vụ hỗ trợ.
              </SheetDescription>
            </div>
            {room ? (
              <StatusBadge
                tone={room.status === "AVAILABLE" ? "success" : "neutral"}
                className="mt-0.5 shrink-0"
              >
                <span className="sr-only">Trạng thái: </span>
                {ROOM_STATUS_LABELS[room.status]}
              </StatusBadge>
            ) : null}
          </div>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {room ? (
            <div className="space-y-6">
              <section
                aria-labelledby="room-overview-heading"
                className="space-y-3"
              >
                <h2
                  id="room-overview-heading"
                  className="text-sm font-semibold text-foreground"
                >
                  Thông tin phòng
                </h2>
                <dl className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">
                      Loại phòng
                    </dt>
                    <dd className="mt-1 break-words font-medium">
                      {ROOM_TYPE_LABELS[room.type]}
                    </dd>
                  </div>
                  <div className="min-w-0 sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">
                      Dịch vụ hỗ trợ
                    </dt>
                    <dd className="mt-2">
                      {room.type === "RECEPTION" ? (
                        <span className="inline-flex rounded-full bg-secondary px-2.5 py-1 text-sm text-secondary-foreground">
                          Phục vụ hỗ trợ
                        </span>
                      ) : room.supportedServices.length > 0 ? (
                        <ul className="flex flex-wrap gap-2">
                          {room.supportedServices.map((service) => (
                            <li
                              key={service.id}
                              className="max-w-full rounded-full bg-secondary px-2.5 py-1 text-sm text-secondary-foreground"
                            >
                              {service.name}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-sm text-muted-foreground">
                          Chưa gán dịch vụ
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
              </section>

              <section
                aria-labelledby="room-description-heading"
                className="space-y-3"
              >
                <h2
                  id="room-description-heading"
                  className="text-sm font-semibold text-foreground"
                >
                  Mô tả phòng
                </h2>
                {room.description ? (
                  <details
                    key={room.id}
                    className="group rounded-lg border bg-muted/30"
                  >
                    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 py-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden">
                      <span>Mô tả chi tiết</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs font-normal text-muted-foreground">
                        <span className="group-open:hidden">Xem nội dung</span>
                        <span className="hidden group-open:inline">
                          Thu gọn
                        </span>
                        <ChevronDown
                          aria-hidden="true"
                          className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                        />
                      </span>
                    </summary>
                    <p className="border-t px-4 py-3 text-sm leading-6 break-words text-foreground">
                      {room.description}
                    </p>
                  </details>
                ) : (
                  <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
                    Chưa có mô tả cho phòng này.
                  </p>
                )}
              </section>
            </div>
          ) : (
            <div className="space-y-3" aria-busy="true">
              {[0, 1, 2, 3].map((n) => (
                <Skeleton key={n} className="h-8 w-full" />
              ))}
            </div>
          )}
        </div>
        {room?.allowedActions.includes("changeStatus") ? (
          <SheetFooter className="mt-0 shrink-0 border-t bg-background px-5 py-4">
            <Button
              variant="outline"
              className="min-h-11 w-full"
              onClick={() => onRequestStatusChange(room)}
            >
              {toSuspended ? "Đánh dấu tạm ngưng" : "Đánh dấu sẵn sàng"}
            </Button>
          </SheetFooter>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
