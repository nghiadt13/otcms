"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { DetailList } from "@/components/admin/DetailList";
import { StatusBadge } from "@/components/admin/StatusBadge";
import {
  EXAM_FEE_STATUS_LABELS,
  EXAM_FEE_STATUS_TONE,
} from "@/lib/domain/clinicVisit";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatDateTime } from "@/lib/format/formatDate";
import type { Appointment } from "../types/appointment";
import {
  cancelAdminAppointment,
  getAdminRescheduleSlots,
  rescheduleAdminAppointment,
} from "../api/appointmentAdminLiveApi";
import { AppointmentStatusBadge } from "./AppointmentStatusBadge";
import { CancelAppointmentWithReasonDialog } from "./CancelAppointmentWithReasonDialog";
import { RescheduleAppointmentDialog } from "./RescheduleAppointmentDialog";

type AppointmentDetailSheetProps = {
  appointment: Appointment | null;
  onClose: () => void;
  onChanged: () => void;
};

/** Chi tiết và thao tác với lịch hẹn. */
export function AppointmentDetailSheet({
  appointment,
  onClose,
  onChanged,
}: AppointmentDetailSheetProps) {
  const [action, setAction] = useState<"cancel" | "reschedule" | null>(null);
  const loadSlots = useCallback(
    (date: string, signal: AbortSignal) =>
      getAdminRescheduleSlots(appointment!.id, date, signal),
    [appointment],
  );
  const examFeePaid = appointment?.examFeePaid;
  const examFeeStatus =
    examFeePaid == null ? null : examFeePaid ? "PAID" : "PENDING_PAYMENT";

  return (
    <>
      <Sheet
        open={appointment !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAction(null);
            onClose();
          }
        }}
      >
        <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Chi tiết lịch hẹn</SheetTitle>
            <SheetDescription>Thông tin lịch hẹn.</SheetDescription>
          </SheetHeader>
          {appointment ? (
            <div className="px-4 pb-4">
              <DetailList
                items={[
                  {
                    label: "Ngày giờ",
                    value: (
                      <span className="tabular-nums">
                        {formatDateTime(appointment.startAt)}
                      </span>
                    ),
                  },
                  {
                    label: "Bệnh nhân",
                    value: (
                      <>
                        <div>{appointment.patientName}</div>
                        {appointment.bookedForDependent ? (
                          <div className="text-xs text-muted-foreground">
                            Đặt cho người phụ thuộc
                          </div>
                        ) : null}
                      </>
                    ),
                  },
                  { label: "Dịch vụ", value: appointment.serviceName },
                  {
                    label: "Bác sĩ",
                    value: appointment.doctor?.fullName ?? "Chưa chỉ định",
                  },
                  {
                    label: "Trạng thái",
                    value: (
                      <AppointmentStatusBadge
                        status={appointment.status}
                        requiresReception={appointment.requiresReception}
                      />
                    ),
                  },
                  {
                    label: "Phí khám",
                    value: examFeeStatus ? (
                      <StatusBadge tone={EXAM_FEE_STATUS_TONE[examFeeStatus]}>
                        {EXAM_FEE_STATUS_LABELS[examFeeStatus]}
                      </StatusBadge>
                    ) : (
                      <StatusBadge tone="neutral">Chưa rõ</StatusBadge>
                    ),
                  },
                ]}
              />
              {(appointment.status === "BOOKED" ||
                (appointment.status === "NO_SHOW" &&
                  appointment.examFeePaid === true)) && (
                <div className="mt-4 space-y-2">
                  {appointment.status === "NO_SHOW" ? (
                    <p className="text-xs text-muted-foreground">
                      Bệnh nhân đã thanh toán phí khám. Bạn có thể đổi lịch hẹn
                      sang ca hoặc bác sĩ khác.
                    </p>
                  ) : null}
                  <div className="flex gap-2">
                    <Button onClick={() => setAction("reschedule")}>
                      {appointment.status === "NO_SHOW"
                        ? "Đổi sang ca khác"
                        : "Đổi giờ"}
                    </Button>
                    {appointment.status === "BOOKED" ? (
                      <Button
                        variant="outline"
                        onClick={() => setAction("cancel")}
                      >
                        Hủy lịch
                      </Button>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
      {appointment && (
        <>
          <CancelAppointmentWithReasonDialog
            open={action === "cancel"}
            onClose={() => setAction(null)}
            onConfirm={async (reason, clinicFault) => {
              await cancelAdminAppointment(appointment.id, reason, clinicFault);
              onChanged();
              onClose();
            }}
          />
          <RescheduleAppointmentDialog
            currentDoctorId={appointment.doctor?.id}
            open={action === "reschedule"}
            onClose={() => setAction(null)}
            loadSlots={loadSlots}
            onConfirm={async (slot, reason) => {
              await rescheduleAdminAppointment(
                appointment.id,
                slot.doctorId,
                slot.startTime,
                reason,
              );
              onChanged();
              onClose();
            }}
          />
        </>
      )}
    </>
  );
}
