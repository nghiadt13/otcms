"use client";

import { NotificationListManagement } from "@/features/notifications/components/NotificationListManagement";
import { ownerRecordHref } from "@/features/notifications/utils/notificationRecordLinks";

export function OwnerNotificationsClient() {
  return <NotificationListManagement resolveRecordHref={ownerRecordHref} />;
}
