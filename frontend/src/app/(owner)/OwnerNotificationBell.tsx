"use client";

import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { ownerRecordHref } from "@/features/notifications/utils/notificationRecordLinks";
import { OWNER_ROUTES } from "@/lib/routes/ownerRoutes";

export function OwnerNotificationBell() {
  return (
    <NotificationBell
      allNotificationsHref={OWNER_ROUTES.notifications}
      resolveRecordHref={ownerRecordHref}
    />
  );
}
