"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { MyAccountProfile } from "@/features/my-account/components/MyAccountProfile";
import { PatientNotificationsScreen } from "@/features/notifications/components/PatientNotificationsScreen";
import type { NotificationRecordHrefResolver } from "@/features/notifications/utils/notificationRecordLinks";
import { CancelAppointmentWithReasonDialog } from "@/features/appointments/components/CancelAppointmentWithReasonDialog";
import { RescheduleAppointmentDialog } from "@/features/appointments/components/RescheduleAppointmentDialog";
import {
  cancelReceptionAppointment,
  getReceptionRescheduleAvailability,
  rescheduleReceptionAppointment,
  type ReceptionAppointment,
} from "@/features/patient-reception/api/receptionLiveApi";
import type { QueueRescheduleDialogProps } from "@/features/patient-reception/components/QueueScreen";
import { ReceptionScreen } from "@/features/patient-reception/components/ReceptionScreen";
import type { ReceptionSection } from "@/features/patient-reception/navigation";
import { ShiftUnavailabilityRequests } from "@/features/staff-shifts/components/ShiftUnavailabilityRequests";

const resolveReceptionNotificationHref: NotificationRecordHrefResolver = (
  record,
) => {
  switch (record.kind) {
    case "APPOINTMENT":
      return "/reception/appointments";
    case "VISIT":
      return "/reception/visits";
    case "PAYMENT":
      return "/reception/payment-history";
    case "SHIFT_REQUEST":
      return "/reception/shift-requests";
    case "REFUND_REQUEST":
      return "/reception/refunds";
    default:
      return null;
  }
};

function ReceptionNotifications() {
  return (
    <PatientNotificationsScreen
      resolveRecordHref={resolveReceptionNotificationHref}
    />
  );
}

function AppointmentActions({
  appointment,
  onChanged,
}: {
  appointment: ReceptionAppointment;
  onChanged: () => void;
}) {
  const [action, setAction] = useState<"cancel" | "reschedule" | null>(null);
  const loadSlots = useCallback(
    (date: string, signal: AbortSignal) =>
      getReceptionRescheduleAvailability(
        appointment.id,
        date,
        date,
        signal,
      ).then((result) => result.slots),
    [appointment.id],
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button onClick={() => setAction("reschedule")}>Đổi lịch hẹn</Button>
      {appointment.status === "CONFIRMED" ? (
        <Button variant="outline" onClick={() => setAction("cancel")}>
          Hủy lịch
        </Button>
      ) : null}
      <CancelAppointmentWithReasonDialog
        open={action === "cancel"}
        onClose={() => setAction(null)}
        onConfirm={async (reason, clinicFault) => {
          await cancelReceptionAppointment({
            appointmentId: appointment.id,
            reason,
            clinicFault,
          });
          onChanged();
        }}
      />
      <RescheduleAppointmentDialog
        currentDoctorId={appointment.doctorId}
        open={action === "reschedule"}
        onClose={() => setAction(null)}
        loadSlots={loadSlots}
        onConfirm={async (slot, reason) => {
          await rescheduleReceptionAppointment({
            appointmentId: appointment.id,
            doctorId: slot.doctorId,
            startTime: slot.startTime,
            reason,
          });
          onChanged();
        }}
      />
    </div>
  );
}

function QueueAppointmentRescheduleDialog({
  appointmentId,
  currentDoctorId,
  open,
  onClose,
  onChanged,
}: QueueRescheduleDialogProps) {
  const loadSlots = useCallback(
    (date: string, signal: AbortSignal) =>
      getReceptionRescheduleAvailability(
        appointmentId,
        date,
        date,
        signal,
      ).then((result) => result.slots),
    [appointmentId],
  );
  return (
    <RescheduleAppointmentDialog
      currentDoctorId={currentDoctorId}
      open={open}
      onClose={onClose}
      loadSlots={loadSlots}
      onConfirm={async (slot, reason) => {
        await rescheduleReceptionAppointment({
          appointmentId,
          doctorId: slot.doctorId,
          startTime: slot.startTime,
          reason,
        });
        onChanged();
      }}
    />
  );
}

export function ReceptionScreenComposition({
  section,
}: {
  section: ReceptionSection;
}) {
  if (section === "shift-requests") return <ShiftUnavailabilityRequests />;
  return (
    <ReceptionScreen
      section={section}
      appointmentActions={AppointmentActions}
      queueRescheduleDialog={QueueAppointmentRescheduleDialog}
      accountComponent={MyAccountProfile}
      notificationsComponent={ReceptionNotifications}
    />
  );
}
