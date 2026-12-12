"use client";

import { NotificationListManagement } from "@/features/notifications/components/NotificationListManagement";
import { doctorRecordHref } from "@/features/notifications/utils/notificationRecordLinks";

export function DoctorNotificationsClient() {
  return (
    <NotificationListManagement
      resolveRecordHref={doctorRecordHref}
      variant="doctor"
    />
  );
}
