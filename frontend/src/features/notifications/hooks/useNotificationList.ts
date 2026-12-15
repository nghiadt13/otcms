"use client";

import { useCursorPagedList } from "@/hooks/useCursorPagedList";
import { listMyNotifications } from "../api/notificationApi";
import type {
  NotificationItem,
  NotificationListFilters,
} from "../types/notification";

/** Danh sách thông báo của tôi, phân trang. Hộp thư dùng size mặc định, chuông dùng 5. */
export function useNotificationList(pageSize?: number) {
  return useCursorPagedList<NotificationItem, NotificationListFilters>(
    listMyNotifications,
    {},
    pageSize,
  );
}
