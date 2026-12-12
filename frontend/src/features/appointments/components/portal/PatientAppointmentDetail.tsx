"use client";

import Link from "next/link";
import { notFound } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BellRing, ChevronLeft, Info, Route } from "lucide-react";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { PortalPageHeader } from "@/components/patient/PortalPageHeader";
import { buttonVariants } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { isApiError } from "@/lib/api/apiError";
import {
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_STATUS_TONE,
} from "@/lib/domain/clinicVisit";
import { todayIsoDate } from "@/lib/format/formatDate";
import { formatAppMessage, messageFromError } from "@/lib/messages/appMessages";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";
import {
  getMyRescheduleSlots,
  requestUnavailabilityRefund,
  rescheduleMyAppointment,
} from "../../api/patientAppointmentLiveApi";
import { usePatientAppointment } from "../../hooks/usePatientAppointment";
import { usePatientExamQueueEntry } from "../../hooks/usePatientExamQueueEntry";
import { dateOfStart } from "../../schema/bookingTime";
import type { PatientAppointment } from "../../types/patientAppointment";
import { RescheduleAppointmentDialog } from "../RescheduleAppointmentDialog";
import { PatientAppointmentActions } from "./PatientAppointmentActions";
import { PatientArrivalQrCheckIn } from "./PatientArrivalQrCheckIn";
import { PatientAppointmentFacts } from "./PatientAppointmentFacts";
import { PatientCancelDialog } from "./PatientCancelDialog";
import { PatientExamQueueStatus } from "./PatientExamQueueStatus";
import { PatientLoadError } from "./PatientLoadError";
import {
  appointmentDetailTitle,
  cancelledRefundNotice,
} from "./patientAppointmentPresentation";

// Chi tiết một lịch hẹn (UC23, UC24). Lịch không có hoặc ngoài phạm vi (404/403 MSG-29) đi tới
// trang không tìm thấy của khu, không lộ lý do. Mọi nút theo `allowedActions` của BE.

export function PatientAppointmentDetail({ id }: { id: string }) {
  const { appointment, loadedAt, loading, error, reload, replace } =
    usePatientAppointment(id);
  const queue = usePatientExamQueueEntry(appointment?.visitId ?? null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundDate, setRefundDate] = useState("");
  const [refundError, setRefundError] = useState("");
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundNoticeText, setRefundNoticeText] = useState("");

  if (error && isApiError(error) && error.code === "MSG-29") notFound();

  if (loading)
    return (
      <DetailFrame title="Chi tiết lịch hẹn">
        <DetailSkeleton />
      </DetailFrame>
    );
  if (error || !appointment)
    return (
      <DetailFrame title="Chi tiết lịch hẹn">
        <PatientLoadError message={messageFromError(error)} onRetry={reload} />
      </DetailFrame>
    );

  // Mốc tính theo lúc tải lịch (`loadedAt`, cùng lúc BE tính allowedActions): đã tới giờ chưa, và có
  // phải ngày hôm nay (giờ VN) không.
  const started = Date.parse(appointment.startAt) <= loadedAt;
  const paid = appointment.examFee.status === "PAID";
  const feeSettled = paid || appointment.examFee.status === "NOT_REQUIRED";
  const isToday =
    dateOfStart(appointment.startAt) === todayIsoDate(new Date(loadedAt));
  // Check-in QR chỉ trong ngày hẹn, khi phí đã xong (A7); trong ngày không có khung giờ.
  const canArriveByQr =
    appointment.status === "BOOKED" && isToday && feeSettled;
  // Còn dưới hạn tự hủy (lịch chưa thanh toán): không có nút hủy, nhắc bằng MSG-32 (plan B1).
  const cancelWindowClosed =
    appointment.status === "BOOKED" &&
    !started &&
    !paid &&
    !appointment.allowedActions.includes("cancel");
  const canCancel = appointment.allowedActions.includes("cancel");
  // Lịch đã trả phí còn đủ 2 giờ: được hủy (phí không hoàn, BR-22, MSG-93); không tự đổi lịch trực tuyến.
  const paidNote = canCancel
    ? "Nếu hủy lịch, phí khám đã thanh toán sẽ không được hoàn lại. Cần đổi giờ hoặc hỗ trợ hoàn tiền, vui lòng liên hệ quầy lễ tân."
    : "Đã quá hạn tự hủy lịch (ít nhất 2 giờ trước giờ hẹn). Lịch hẹn đã thanh toán không thể tự hủy trực tuyến; nếu cần đổi giờ hoặc hỗ trợ đặc biệt, vui lòng liên hệ quầy lễ tân.";
  // Vừa chọn hoàn tiền trong phiên này thì đã có thông báo riêng (refundNoticeText), không nhắc lại.
  const refundStatusText = refundNoticeText
    ? null
    : cancelledRefundNotice(appointment.status, appointment.examFee);

  return (
    <DetailFrame
      title={appointmentDetailTitle(appointment.startAt)}
      status={appointment}
    >
      {refundNoticeText ? (
        <Alert>
          <AlertDescription className="text-base font-medium text-primary">
            {refundNoticeText}
          </AlertDescription>
        </Alert>
      ) : null}
      {appointment.status === "BOOKED" &&
      appointment.receptionQueueNumber != null ? (
        <section
          aria-label="Số thứ tự tiếp nhận"
          role={appointment.calledCounterLabel ? "status" : undefined}
          className={
            appointment.calledCounterLabel
              ? "flex items-center justify-between gap-4 rounded-xl border border-coral bg-coral-soft p-4 sm:p-5"
              : "flex items-center justify-between gap-4 rounded-xl border border-primary/25 bg-primary/5 p-4 sm:p-5"
          }
        >
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-base font-semibold text-foreground">
              Số thứ tự tiếp nhận
            </p>
            {appointment.calledCounterLabel ? (
              <p className="flex items-start gap-2 text-sm font-semibold text-coral-strong">
                <BellRing aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>
                  Đang gọi tới {appointment.calledCounterLabel}. Vui lòng di
                  chuyển đến quầy để làm thủ tục tiếp nhận.
                </span>
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Thứ tự ưu tiên tại phòng khám
              </p>
            )}
          </div>
          <div
            className={
              appointment.calledCounterLabel
                ? "flex min-w-22 shrink-0 flex-col items-center justify-center rounded-xl border border-coral bg-card px-4 py-2.5 text-center shadow-2xs"
                : "flex min-w-22 shrink-0 flex-col items-center justify-center rounded-xl border border-primary/25 bg-card px-4 py-2.5 text-center shadow-2xs"
            }
          >
            <span className="text-[0.6875rem] font-semibold tracking-wider text-muted-foreground uppercase">
              Số thứ tự
            </span>
            <span
              className={
                appointment.calledCounterLabel
                  ? "text-3xl leading-tight font-bold text-coral-strong tabular-nums"
                  : "text-3xl leading-tight font-bold text-primary tabular-nums"
              }
            >
              #{appointment.receptionQueueNumber}
            </span>
          </div>
        </section>
      ) : appointment.status === "BOOKED" && appointment.calledCounterLabel ? (
        <Alert role="status">
          <AlertDescription className="text-base font-medium">
            Đang gọi tới {appointment.calledCounterLabel}. Vui lòng di chuyển
            đến quầy để làm thủ tục tiếp nhận.
          </AlertDescription>
        </Alert>
      ) : null}
      <PatientAppointmentFacts
        appointment={appointment}
        hideReceptionQueueNumber={appointment.status === "BOOKED"}
      />
      {refundStatusText ? (
        <AppointmentNotice>{refundStatusText}</AppointmentNotice>
      ) : null}
      {queue.entry ? <PatientExamQueueStatus entry={queue.entry} /> : null}
      {queue.error ? (
        <p className="text-base text-destructive" role="alert">
          {messageFromError(queue.error)}
        </p>
      ) : null}
      {canArriveByQr ? (
        <PatientArrivalQrCheckIn
          appointment={appointment}
          onRecorded={() => void reload()}
        />
      ) : null}
      {appointment.status === "BOOKED" && !started ? (
        <aside
          aria-labelledby="appointment-visit-notes"
          className="rounded-xl border border-warning/25 bg-warning-soft p-4 text-warning"
        >
          <div className="flex items-center gap-2">
            <Info aria-hidden className="size-5 shrink-0" />
            <h2
              className="text-base font-semibold"
              id="appointment-visit-notes"
            >
              Lưu ý khi đến khám
            </h2>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">
            <li>Vui lòng có mặt trước 15 phút so với giờ hẹn.</li>
            <li>Mang theo CCCD/hộ chiếu và thẻ BHYT (nếu có).</li>
          </ul>
        </aside>
      ) : null}
      {appointment.status === "BOOKED" && started && paid ? (
        <AppointmentNotice>
          Lịch hẹn đã qua và phí khám đã thanh toán. Vui lòng liên hệ lễ tân để
          được hỗ trợ.
        </AppointmentNotice>
      ) : null}
      {cancelWindowClosed ? (
        <AppointmentNotice>{formatAppMessage("MSG-32")}</AppointmentNotice>
      ) : null}
      {appointment.status === "BOOKED" && !started && paid ? (
        <AppointmentNotice>{paidNote}</AppointmentNotice>
      ) : null}
      {appointment.status === "BOOKED" ? (
        <Link
          href={PATIENT_ROUTES.visitGuide(paid)}
          className={
            buttonVariants({ variant: "outline" }) +
            " h-11 w-full gap-2 border-primary/30 text-primary hover:bg-primary/5 sm:w-auto"
          }
        >
          <Route aria-hidden className="size-4" />
          Xem quy trình khám bệnh
        </Link>
      ) : null}
      <PatientAppointmentActions
        appointment={appointment}
        onRequestCancel={() => setCancelOpen(true)}
        onRequestReschedule={() => setRescheduleOpen(true)}
        onRequestRefund={() => {
          setRefundError("");
          setRefundOpen(true);
        }}
      />
      <Dialog open={refundOpen} onOpenChange={setRefundOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Chọn ngày đến nhận hoàn tiền</DialogTitle>
            <DialogDescription>
              Vui lòng chọn ngày đến phòng khám để nhận lại tiền (trừ Thứ 7 và
              Chủ nhật).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Ngày đến nhận tiền</span>
              <Input
                type="date"
                value={refundDate}
                onChange={(e) => {
                  setRefundDate(e.target.value);
                  setRefundError("");
                }}
              />
            </label>
            {refundError ? (
              <p role="alert" className="text-sm text-destructive">
                {refundError}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRefundOpen(false)}
              disabled={refundBusy}
            >
              Đóng
            </Button>
            <Button
              type="button"
              disabled={refundBusy}
              onClick={async () => {
                const err = validatePatientRefundDate(refundDate);
                if (err) {
                  setRefundError(err);
                  return;
                }
                setRefundBusy(true);
                setRefundError("");
                try {
                  await requestUnavailabilityRefund(appointment.id, {
                    refundDate,
                  });
                  setRefundOpen(false);
                  setRefundNoticeText(
                    `Đã xác nhận yêu cầu hoàn tiền. Vui lòng đến phòng khám vào ngày ${refundDate} để nhận lại tiền.`,
                  );
                  await reload();
                } catch (cause) {
                  setRefundError(messageFromError(cause));
                } finally {
                  setRefundBusy(false);
                }
              }}
            >
              Xác nhận hoàn tiền
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <RescheduleAppointmentDialog
        open={rescheduleOpen}
        onClose={() => setRescheduleOpen(false)}
        requireReason={false}
        loadSlots={(date, signal) =>
          getMyRescheduleSlots(appointment.id, date, signal)
        }
        onConfirm={async (slot) => {
          const updated = await rescheduleMyAppointment(appointment.id, {
            startTime: slot.startTime,
            doctorId: slot.doctorId,
          });
          replace(updated);
          setRescheduleOpen(false);
        }}
      />
      <PatientCancelDialog
        appointment={appointment}
        onCancelled={(next: PatientAppointment) => replace(next)}
        onOpenChange={setCancelOpen}
        onReload={reload}
        open={cancelOpen}
      />
    </DetailFrame>
  );
}

function validatePatientRefundDate(value: string): string | null {
  if (!value) return "Vui lòng chọn ngày đến nhận hoàn tiền.";
  const today = todayIsoDate();
  if (value <= today) return "Ngày đến nhận hoàn tiền phải sau ngày hôm nay.";
  const [y, m, d] = value.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (day === 0 || day === 6) {
    return "Không thể chọn Thứ 7 hoặc Chủ nhật để đến nhận hoàn tiền.";
  }
  return null;
}

function AppointmentNotice({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/50 p-4 text-base text-muted-foreground">
      <Info aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
      <p className="min-w-0 leading-relaxed">{children}</p>
    </div>
  );
}

/** Khung chung: đường về danh sách, tiêu đề (một h1) và nội dung. */
function DetailFrame({
  title,
  status,
  children,
}: {
  title: string;
  status?: PatientAppointment;
  children: ReactNode;
}) {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Link
          className="inline-flex min-h-11 items-center gap-1 text-base font-medium text-primary underline-offset-4 hover:underline"
          href={PATIENT_ROUTES.appointments}
        >
          <ChevronLeft aria-hidden className="size-5" />
          Lịch hẹn
        </Link>
        <PortalPageHeader
          description={
            status ? (
              <StatusBadge tone={APPOINTMENT_STATUS_TONE[status.status]}>
                {APPOINTMENT_STATUS_LABELS[status.status]}
              </StatusBadge>
            ) : undefined
          }
          title={title}
        />
      </div>
      {children}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4" role="status">
      <span className="sr-only">Đang tải lịch hẹn</span>
      <Skeleton className="h-6 w-24" />
      <div className="divide-y divide-border/60 overflow-hidden rounded-xl border">
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <div className="flex items-center gap-3 px-4 py-3" key={row}>
            <Skeleton className="size-4 shrink-0 rounded-full" />
            <div className="grid flex-1 gap-1.5 sm:grid-cols-[8.5rem_1fr]">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-5 w-full max-w-64" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
