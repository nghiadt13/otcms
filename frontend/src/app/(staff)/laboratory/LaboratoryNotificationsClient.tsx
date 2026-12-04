"use client";

import { NotificationListManagement } from "@/features/notifications/components/NotificationListManagement";
import type { NotificationRecordHrefResolver } from "@/features/notifications/utils/notificationRecordLinks";

const resolveLaboratoryNotificationHref: NotificationRecordHrefResolver = (
  record,
) => (record.kind === "SHIFT_REQUEST" ? "/laboratory/shift-requests" : null);

export function LaboratoryNotificationsClient() {
  return (
    <NotificationListManagement
      resolveRecordHref={resolveLaboratoryNotificationHref}
    />
  );
}
