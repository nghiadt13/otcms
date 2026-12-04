import { OwnerShell } from "@/features/owner-shell/components/OwnerShell";
import { OwnerAccess } from "@/features/owner-administrators/components/OwnerAccess";
import { OwnerNotificationBell } from "../OwnerNotificationBell";
export default function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <OwnerAccess>
      <OwnerShell notificationSlot={<OwnerNotificationBell />}>
        {children}
      </OwnerShell>
    </OwnerAccess>
  );
}
