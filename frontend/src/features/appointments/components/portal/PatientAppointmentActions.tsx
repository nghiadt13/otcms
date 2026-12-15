"use client";

import { CalendarClock, CreditCard, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { publicButtonClass } from "@/components/brand/publicButtonStyles";
import { cn } from "@/lib/utils";
import type { PatientAppointment } from "../../types/patientAppointment";
import { PaymentTermsDialog } from "./PaymentTermsDialog";
import { visitHrefOf } from "./patientAppointmentPresentation";

// Nút của chi tiết lịch.
// Phân cấp thị giác theo ưu tiên hành động:
// - Mobile (<640px): nút chính (Thanh toán trực tuyến / Xem tiến độ lượt khám) full-width ở hàng đầu;
//   các nút phụ/cảnh báo (Đổi lịch hẹn, Hoàn tiền, Hủy lịch hẹn) chia lưới 2 cột đều nhau ở hàng dưới
//   (nếu chỉ có 1 nút phụ thì kéo full-width để không bị lẻ loi).
// - Desktop (>=640px): cùng một hàng theo thứ tự Chính -> Phụ -> Hủy (đẩy sang phải tách biệt).

export function PatientAppointmentActions({
  appointment,
  onRequestCancel,
  onRequestReschedule,
  onRequestRefund,
}: {
  appointment: PatientAppointment;
  onRequestCancel: () => void;
  onRequestReschedule?: () => void;
  onRequestRefund?: () => void;
}) {
  const [termsOpen, setTermsOpen] = useState(false);
  const canPay = appointment.allowedActions.includes("payExamFee");
  const canCancel = appointment.allowedActions.includes("cancel");
  const canReschedule =
    appointment.status === "BOOKED" &&
    Boolean(onRequestReschedule) &&
    (Boolean(appointment.doctorUnavailable || appointment.refundEligible) ||
      appointment.allowedActions.includes("reschedule"));
  const canRefundForUnavailability =
    Boolean(appointment.refundEligible) &&
    appointment.status === "BOOKED" &&
    appointment.examFee.status === "PAID" &&
    Boolean(onRequestRefund);
  const visitHref = visitHrefOf(appointment.visitId);
  const secondaryCount =
    (canReschedule ? 1 : 0) +
    (canRefundForUnavailability ? 1 : 0) +
    (canCancel ? 1 : 0);

  if (
    !canPay &&
    secondaryCount === 0 &&
    !visitHref
  )
    return null;

  return (
    <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
      {visitHref ? (
        <Link
          className={cn(
            publicButtonClass("primary"),
            "col-span-2 w-full sm:w-auto",
          )}
          href={visitHref}
        >
          Xem tiến độ lượt khám
        </Link>
      ) : null}
      {canPay ? (
        <button
          className={cn(
            publicButtonClass("primary"),
            "col-span-2 w-full sm:w-auto sm:min-w-52",
          )}
          onClick={() => setTermsOpen(true)}
          type="button"
        >
          <CreditCard aria-hidden className="size-4 shrink-0" />
          Thanh toán trực tuyến
        </button>
      ) : null}
      {canReschedule ? (
        <button
          className={cn(
            publicButtonClass("secondary"),
            secondaryCount === 1 ? "col-span-2 w-full" : "w-full",
            "sm:w-auto",
          )}
          onClick={onRequestReschedule}
          type="button"
        >
          <CalendarClock aria-hidden className="size-4 shrink-0" />
          Đổi lịch hẹn
        </button>
      ) : null}
      {canRefundForUnavailability ? (
        <button
          className={cn(
            publicButtonClass("secondary"),
            secondaryCount === 1 ? "col-span-2 w-full" : "w-full",
            "sm:w-auto",
          )}
          onClick={onRequestRefund}
          type="button"
        >
          <RotateCcw aria-hidden className="size-4 shrink-0" />
          Hoàn tiền
        </button>
      ) : null}
      {canCancel ? (
        <button
          className={cn(
            publicButtonClass("secondary"),
            "border-destructive/30 text-destructive hover:border-destructive/50 hover:bg-destructive/5 hover:text-destructive",
            secondaryCount === 1 || (secondaryCount === 3 && !canPay)
              ? "col-span-2 w-full"
              : "w-full",
            "sm:ml-auto sm:w-auto",
          )}
          onClick={onRequestCancel}
          type="button"
        >
          Hủy lịch hẹn
        </button>
      ) : null}
      {canPay ? (
        <PaymentTermsDialog
          appointmentId={appointment.id}
          onOpenChange={setTermsOpen}
          open={termsOpen}
        />
      ) : null}
    </div>
  );
}
