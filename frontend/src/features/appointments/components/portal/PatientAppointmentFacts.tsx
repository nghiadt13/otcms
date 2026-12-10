import type { ComponentType } from "react";
import {
  CalendarClock,
  ClipboardList,
  DoorOpen,
  Hash,
  Stethoscope,
  UserCheck,
  UserRound,
  Wallet,
} from "lucide-react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import {
  EXAM_FEE_STATUS_LABELS,
  EXAM_FEE_STATUS_TONE,
} from "@/lib/domain/clinicVisit";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { cn } from "@/lib/utils";
import type { PatientAppointment } from "../../types/patientAppointment";
import {
  appointmentWhenLabel,
  patientOfLabel,
  visitTypeLabel,
} from "./patientAppointmentPresentation";

// Các dòng thông tin của một lịch dưới dạng Phiếu khám (đồng bộ với màn Kiểm tra lại lịch hẹn).
// Khi lịch đang ở trạng thái BOOKED, thẻ STT tiếp nhận lớn đã hiện ngay phía trên nên ẩn dòng
// STT trong bảng để không lặp thông tin.
export function PatientAppointmentFacts({
  appointment,
  hideReceptionQueueNumber = false,
}: {
  appointment: PatientAppointment;
  hideReceptionQueueNumber?: boolean;
}) {
  const showQueueRow =
    !hideReceptionQueueNumber && appointment.receptionQueueNumber != null;

  const items: {
    icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
    label: string;
    value: string;
    numeric?: boolean;
    highlight?: boolean;
  }[] = [
    ...(showQueueRow
      ? [
          {
            icon: Hash,
            label: "STT tiếp nhận",
            value: `#${appointment.receptionQueueNumber}`,
            numeric: true,
          },
        ]
      : []),
    {
      icon: CalendarClock,
      label: "Giờ khám",
      value: appointmentWhenLabel(appointment.startAt),
      numeric: true,
      highlight: true,
    },
    {
      icon: UserRound,
      label: "Người khám",
      value: patientOfLabel(appointment.patient),
    },
    {
      icon: Stethoscope,
      label: "Dịch vụ",
      value: appointment.service.name,
    },
    {
      icon: UserCheck,
      label: "Bác sĩ",
      value: appointment.doctor.fullName,
    },
    {
      icon: DoorOpen,
      label: "Phòng",
      value: appointment.roomName,
    },
    {
      icon: ClipboardList,
      label: "Loại khám",
      value: visitTypeLabel(appointment.isFollowUp),
    },
  ];

  return (
    <dl className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-secondary/25 text-base">
      {items.map(({ icon: Icon, label, value, numeric, highlight }) => (
        <div className="flex items-start gap-3 px-4 py-3" key={label}>
          <Icon
            aria-hidden={true}
            className="mt-0.5 size-4 shrink-0 text-primary"
          />
          <div className="grid min-w-0 flex-1 gap-0.5 sm:grid-cols-[8.5rem_1fr] sm:items-baseline sm:gap-x-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd
              className={cn(
                "min-w-0 break-words text-foreground",
                highlight ? "font-semibold" : "font-medium",
                numeric && "tabular-nums",
              )}
            >
              {value}
            </dd>
          </div>
        </div>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-3 bg-secondary/70 px-4 py-3.5">
        <dt className="flex items-center gap-2 text-base font-medium text-foreground">
          <Wallet aria-hidden className="size-4 shrink-0 text-primary" />
          <span>Phí khám</span>
        </dt>
        <dd className="flex flex-wrap items-center justify-end gap-2.5">
          <StatusBadge tone={EXAM_FEE_STATUS_TONE[appointment.examFee.status]}>
            {EXAM_FEE_STATUS_LABELS[appointment.examFee.status]}
          </StatusBadge>
          <span className="text-xl font-bold text-primary tabular-nums">
            {formatCurrencyVnd(appointment.examFee.amount)}
          </span>
        </dd>
      </div>
    </dl>
  );
}
