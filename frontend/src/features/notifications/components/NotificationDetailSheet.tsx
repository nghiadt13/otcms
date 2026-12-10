"use client";

import { useState } from "react";
import { Route } from "lucide-react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { VisitProcessGuideDialog } from "@/components/patient/VisitProcessGuideDialog";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatDateTime } from "@/lib/format/formatDate";
import { cn } from "@/lib/utils";
import { useMarkNotificationRead } from "../hooks/useMarkNotificationRead";
import type { NotificationItem } from "../types/notification";
import {
  adminRecordHref,
  type NotificationRecordHrefResolver,
} from "../utils/notificationRecordLinks";
import { NotificationRecordLink } from "./NotificationRecordLink";

export type NotificationSheetSize = "default" | "portal";

type NotificationDetailSheetProps = {
  item: NotificationItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Gọi khi đánh dấu đã đọc thành công để danh sách cập nhật dòng. */
  onMarkedRead: (updated: NotificationItem) => void;
  /** "portal": Sheet từ dưới lên, chữ text-base, nút cao h-12. Mặc định: khu admin. */
  size?: NotificationSheetSize;
  /** Đường dẫn màn của bản ghi liên quan. Mặc định: màn admin (giữ hành vi cũ). */
  resolveRecordHref?: NotificationRecordHrefResolver;
};

/**
 * Chi tiết một thông báo. Sheet không tự đánh dấu đã đọc; màn khu bệnh nhân đánh dấu khi
 * mở dòng (xem PatientNotificationList).
 */
export function NotificationDetailSheet({
  item,
  open,
  onOpenChange,
  onMarkedRead,
  size = "default",
  resolveRecordHref = adminRecordHref,
}: NotificationDetailSheetProps) {
  const portal = size === "portal";
  const [guideOpen, setGuideOpen] = useState(false);
  const { pendingId, markRead } = useMarkNotificationRead();
  const record = item?.relatedRecord ?? null;
  const isReviewInvite =
    portal &&
    item !== null &&
    (item.type === "VISIT_CLOSED_REVIEW_INVITE" ||
      item.title === "Mời bạn đánh giá phòng khám");
  // Bản ghi không còn khả dụng thì không có đường dẫn: ẩn nút Mở.
  const href = record?.available
    ? isReviewInvite && record.kind === "VISIT"
      ? PATIENT_ROUTES.newReview(record.id)
      : resolveRecordHref(record)
    : null;
  const canMarkRead = item?.allowedActions.includes("markRead") ?? false;
  const isBookedNotice =
    item !== null &&
    (item.type === "APPOINTMENT_BOOKED" ||
      item.title === "Đặt lịch khám thành công");
  const isPaidNotice =
    item !== null &&
    (item.type === "APPOINTMENT_PAID" ||
      item.title === "Thanh toán phí khám thành công");
  const showVisitGuide = portal && (isBookedNotice || isPaidNotice);
  const pending = item !== null && pendingId === item.id;
  const largeButton = portal ? "h-12 text-base" : undefined;

  async function handleMarkRead() {
    if (!item) return;
    const updated = await markRead(item.id);
    if (updated) onMarkedRead(updated);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={portal ? "bottom" : "right"}
        className={cn(
          portal
            ? "max-h-[85dvh] overflow-y-auto"
            : "w-full data-[side=right]:w-full data-[side=right]:sm:max-w-md",
        )}
      >
        {item ? (
          <>
            <SheetHeader>
              <SheetTitle className={cn("pr-8", portal && "text-lg")}>
                {item.title}
              </SheetTitle>
              <SheetDescription className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={item.read ? "neutral" : "info"}>
                  {item.read ? "Đã đọc" : "Chưa đọc"}
                </StatusBadge>
                <time dateTime={item.createdAt} className="tabular-nums">
                  {formatDateTime(item.createdAt)}
                </time>
              </SheetDescription>
            </SheetHeader>
            <div className="grid flex-1 content-start gap-4 px-4">
              <p
                className={cn(
                  "leading-relaxed whitespace-pre-line",
                  portal ? "text-base" : "text-sm",
                )}
              >
                {item.content}
              </p>
              {showVisitGuide ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-12 w-full gap-2 border-primary/30 text-base text-primary hover:bg-primary/5"
                  onClick={() => setGuideOpen(true)}
                >
                  <Route aria-hidden className="size-4" />
                  Xem quy trình khám bệnh
                </Button>
              ) : null}
              {record ? (
                <NotificationRecordLink
                  href={href}
                  kind={record.kind}
                  portal={portal}
                />
              ) : null}
            </div>
            <SheetFooter
              className={cn(portal ? "gap-3" : "sm:flex-row sm:justify-end")}
            >
              {canMarkRead ? (
                <Button
                  variant="outline"
                  className={largeButton}
                  disabled={pending}
                  onClick={() => void handleMarkRead()}
                >
                  {pending ? "Đang lưu..." : "Đánh dấu đã đọc"}
                </Button>
              ) : null}
              <Button
                variant="outline"
                className={largeButton}
                onClick={() => onOpenChange(false)}
              >
                Đóng
              </Button>
            </SheetFooter>
          </>
        ) : null}
      </SheetContent>
      {showVisitGuide && item ? (
        <VisitProcessGuideDialog
          open={guideOpen}
          onOpenChange={setGuideOpen}
          prepaid={isPaidNotice}
        />
      ) : null}
    </Sheet>
  );
}
