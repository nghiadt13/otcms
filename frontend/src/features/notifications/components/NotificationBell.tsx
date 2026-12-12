"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell } from "lucide-react";
import { UnreadCountBadge } from "@/components/shell/UnreadCountBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ADMIN_ROUTES } from "@/lib/routes/adminRoutes";
import { cn } from "@/lib/utils";
import { useNotificationList } from "../hooks/useNotificationList";
import { useUnreadNotificationCount } from "../hooks/useUnreadNotificationCount";
import type { NotificationItem } from "../types/notification";
import { NotificationDetailSheet } from "./NotificationDetailSheet";
import { RecentNotificationsList } from "./RecentNotificationsList";
import {
  adminRecordHref,
  type NotificationRecordHrefResolver,
} from "../utils/notificationRecordLinks";

const RECENT_COUNT = 5;

// Chỉ mount khi popover mở nên danh sách tải lúc mở chuông.
function RecentPanel({
  onOpenItem,
}: {
  onOpenItem: (item: NotificationItem) => void;
}) {
  const list = useNotificationList(RECENT_COUNT);
  return <RecentNotificationsList list={list} onOpenItem={onOpenItem} />;
}

/**
 * Chuông ở header: badge số chưa đọc, popover 5 thông báo mới nhất, Sheet chi tiết.
 * `allNotificationsHref`: trang "Xem tất cả" của khu đang dùng chuông (mặc định khu admin).
 */
export function NotificationBell({
  allNotificationsHref = ADMIN_ROUTES.notifications,
  resolveRecordHref = adminRecordHref,
  iconClassName,
}: {
  allNotificationsHref?: string;
  resolveRecordHref?: NotificationRecordHrefResolver;
  iconClassName?: string;
}) {
  const unreadCount = useUnreadNotificationCount();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [selected, setSelected] = useState<NotificationItem | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  function openItem(item: NotificationItem) {
    setSelected(item);
    setPopoverOpen(false);
    setSheetOpen(true);
  }

  return (
    <>
      <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
        <PopoverTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              aria-label={
                unreadCount > 0
                  ? `Thông báo của bạn, ${unreadCount} chưa đọc`
                  : "Thông báo của bạn"
              }
            />
          }
        >
          <Bell aria-hidden className={iconClassName} />
          <UnreadCountBadge count={unreadCount} />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))]">
          <div className="flex items-center justify-between gap-2">
            <PopoverTitle>Thông báo của bạn</PopoverTitle>
            <Link
              href={allNotificationsHref}
              onClick={() => setPopoverOpen(false)}
              className={cn(buttonVariants({ variant: "link", size: "sm" }))}
            >
              Xem tất cả
            </Link>
          </div>
          <RecentPanel onOpenItem={openItem} />
        </PopoverContent>
      </Popover>
      <NotificationDetailSheet
        item={selected}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onMarkedRead={setSelected}
        resolveRecordHref={resolveRecordHref}
      />
    </>
  );
}
