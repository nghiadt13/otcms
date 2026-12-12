"use client";

import { CalendarClock, Stethoscope, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { StatusBadge, type StatusTone } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { apiRequest } from "@/lib/api/client";
import {
  formatDate,
  formatDateTime,
  formatTime,
} from "@/lib/format/formatDate";
import { messageFromError } from "@/lib/messages/appMessages";

type AppointmentDetail = {
  id: string;
  patientName: string | null;
  patientCode: string | null;
  serviceName: string | null;
  servicePrice: number | null;
  doctorDisplayName: string | null;
  status: string;
  bookingSource: string | null;
  purpose: string | null;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  createdAt: string;
  examFeePaid: boolean | null;
  examFeeStatus?: string | null;
  patientRescheduleCount?: number | null;
  remainingReschedules?: number | null;
  maxPatientReschedules?: number | null;
};

const STATUS_VIEW: Record<string, { label: string; tone: StatusTone }> = {
  CONFIRMED: { label: "Đã đặt", tone: "info" },
  BOOKED: { label: "Đã đặt", tone: "info" },
  CHECKED_IN: { label: "Đã tiếp nhận", tone: "success" },
  IN_PROGRESS: { label: "Đang khám", tone: "success" },
  COMPLETED: { label: "Đã hoàn thành", tone: "success" },
  CANCELLED: { label: "Đã hủy", tone: "neutral" },
  NO_SHOW: { label: "Không đến", tone: "warning" },
};

const BOOKING_SOURCE_LABELS: Record<string, string> = {
  PATIENT_ONLINE: "Bệnh nhân đặt trực tuyến",
  RECEPTIONIST_ASSISTED: "Lễ tân đặt giúp",
  DOCTOR_FOLLOW_UP: "Bác sĩ hẹn tái khám",
};

const currency = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});

function doctorName(value: string | null): string {
  if (!value) return "Chưa phân công";
  return /^BS\.?\s*/i.test(value) ? value : `BS. ${value}`;
}

export function DoctorAppointmentDetailSheet({
  appointmentId,
  onClose,
}: {
  appointmentId: string | null;
  onClose: () => void;
}) {
  const [loadedDetail, setLoadedDetail] = useState<{
    key: string;
    appointment: AppointmentDetail | null;
    error: string;
  } | null>(null);
  const [reload, setReload] = useState(0);
  const requestKey = appointmentId ? `${appointmentId}:${reload}` : "";
  const currentDetail = loadedDetail?.key === requestKey ? loadedDetail : null;
  const appointment = currentDetail?.appointment ?? null;
  const error = currentDetail?.error ?? "";
  const loading = appointmentId !== null && currentDetail === null;

  useEffect(() => {
    if (!appointmentId) return;

    const controller = new AbortController();
    const key = `${appointmentId}:${reload}`;
    apiRequest<AppointmentDetail>(
      `/api/v1/appointments/${encodeURIComponent(appointmentId)}`,
      { signal: controller.signal },
    )
      .then((data) => setLoadedDetail({ key, appointment: data, error: "" }))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setLoadedDetail({
            key,
            appointment: null,
            error: messageFromError(cause),
          });
      });

    return () => controller.abort();
  }, [appointmentId, reload]);

  const status = appointment
    ? (STATUS_VIEW[appointment.status] ?? {
        label: "Chưa xác định",
        tone: "neutral" as const,
      })
    : null;

  return (
    <Sheet
      open={appointmentId !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="motion-reduce:transition-none data-[side=right]:w-full data-[side=right]:overflow-hidden data-[side=right]:sm:max-w-2xl">
        <SheetHeader className="shrink-0 gap-3 border-b pr-14 sm:pl-6">
          <SheetTitle>Chi tiết lịch hẹn</SheetTitle>
          <SheetDescription className="sr-only">
            Thông tin bệnh nhân, thời gian khám và tình trạng lịch.
          </SheetDescription>
          {appointment && status ? (
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 wrap-anywhere">
                <p className="text-xl font-semibold">
                  {appointment.patientName ?? "Chưa có tên bệnh nhân"}
                </p>
                {appointment.patientCode ? (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Mã bệnh nhân: {appointment.patientCode}
                  </p>
                ) : null}
              </div>
              <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
            </div>
          ) : null}
        </SheetHeader>

        {loading ? (
          <div
            aria-label="Đang tải chi tiết lịch hẹn"
            className="space-y-4 px-4 sm:px-6"
          >
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
        ) : error ? (
          <div role="alert" className="space-y-3 px-4 sm:px-6">
            <p className="text-sm text-destructive">{error}</p>
            <Button
              variant="outline"
              onClick={() => setReload((value) => value + 1)}
            >
              Thử tải lại
            </Button>
          </div>
        ) : appointment ? (
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6">
            <section
              aria-labelledby="appointment-detail-time"
              className="space-y-2"
            >
              <h2
                id="appointment-detail-time"
                className="flex items-center gap-2 text-sm font-semibold"
              >
                <CalendarClock aria-hidden className="size-4 text-primary" />
                Thời gian
              </h2>
              <dl className="divide-y rounded-xl border bg-card">
                <div className="rounded-t-xl bg-primary/5 px-4 py-3">
                  <dt className="text-sm font-medium text-muted-foreground">
                    Giờ khám
                  </dt>
                  <dd>
                    <time
                      className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums"
                      dateTime={appointment.startTime}
                    >
                      <span className="text-2xl leading-none font-semibold text-primary">
                        {formatTime(appointment.startTime)}
                      </span>
                      <span className="text-sm font-medium">
                        {formatDate(appointment.startTime)}
                      </span>
                    </time>
                  </dd>
                </div>
                <DetailCell
                  label="Dự kiến kết thúc"
                  value={formatDateTime(appointment.endTime)}
                />
                <DetailCell
                  label="Thời lượng"
                  value={`${appointment.durationMinutes} phút`}
                />
                <DetailCell
                  label="Ngày tạo lịch"
                  value={formatDateTime(appointment.createdAt)}
                />
                {appointment.maxPatientReschedules != null ? (
                  <DetailCell
                    label="Đã đổi lịch"
                    value={`${appointment.patientRescheduleCount ?? 0} / ${appointment.maxPatientReschedules} lần${appointment.remainingReschedules != null ? ` · Còn ${appointment.remainingReschedules} lần` : ""}`}
                  />
                ) : null}
              </dl>
            </section>

            <section
              aria-labelledby="appointment-detail-service"
              className="space-y-2"
            >
              <h2
                id="appointment-detail-service"
                className="flex items-center gap-2 text-sm font-semibold"
              >
                <Stethoscope aria-hidden className="size-4 text-primary" />
                Thông tin khám
              </h2>
              <dl className="divide-y rounded-xl border bg-card">
                <DetailCell
                  label="Dịch vụ"
                  value={appointment.serviceName ?? "Chưa xác định"}
                />
                <DetailCell
                  label="Bác sĩ"
                  value={doctorName(appointment.doctorDisplayName)}
                />
                {appointment.purpose ? (
                  <DetailCell
                    label="Lý do đặt lịch"
                    value={appointment.purpose}
                  />
                ) : null}
                <DetailCell
                  label="Nguồn đặt lịch"
                  value={
                    appointment.bookingSource
                      ? (BOOKING_SOURCE_LABELS[appointment.bookingSource] ??
                        "Khác")
                      : "Chưa có thông tin"
                  }
                />
              </dl>
            </section>

            <section
              aria-labelledby="appointment-detail-payment"
              className="space-y-2"
            >
              <h2
                id="appointment-detail-payment"
                className="flex items-center gap-2 text-sm font-semibold"
              >
                <Wallet aria-hidden className="size-4 text-primary" />
                Phí khám
              </h2>
              <dl className="divide-y rounded-xl border bg-card">
                <DetailCell
                  label="Mức phí dịch vụ"
                  value={
                    appointment.servicePrice == null
                      ? "Chưa có thông tin"
                      : currency.format(appointment.servicePrice)
                  }
                />
                <DetailCell
                  label="Tình trạng thanh toán"
                  value={
                    appointment.examFeeStatus === "REFUNDED"
                      ? "Đã hoàn tiền"
                      : appointment.examFeeStatus === "REFUND_PENDING"
                        ? "Chờ hoàn tiền"
                        : appointment.examFeePaid === true
                          ? "Đã thanh toán"
                          : appointment.examFeePaid === false
                            ? "Chưa thanh toán"
                            : "Chưa cập nhật"
                  }
                />
              </dl>
            </section>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function DetailCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 px-4 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm font-medium wrap-anywhere whitespace-pre-wrap">
        {value}
      </dd>
    </div>
  );
}
