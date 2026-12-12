"use client";

import Link from "next/link";
import { useState } from "react";
import { publicButtonClass } from "@/components/brand/publicButtonStyles";
import { cn } from "@/lib/utils";
import type { PatientAppointment } from "../../types/patientAppointment";
import { PaymentTermsDialog } from "./PaymentTermsDialog";
import { visitHrefOf } from "./patientAppointmentPresentation";

// Nút của chi tiết lịch. Mỗi nút chỉ hiện khi `allowedActions` của BE có việc tương ứng (hoặc
// lượt khám đã có): lịch chưa trả phí được hủy (>= 2 giờ trước giờ hẹn) hoặc trả online;
// lịch đã trả phí được hủy (>= 2 giờ trước giờ hẹn, phí không hoàn).
// Phân cấp thị giác: thao tác tiến tới (Thanh toán trực tuyến / Xem tiến độ lượt khám) là nút
// chính (primary); trước khi sang trang thanh toán, người dùng phải đồng ý điều khoản thanh toán.
// Hủy lịch hẹn là nút phụ viền cảnh báo để tránh bấm nhầm.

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
  const canRescheduleForUnavailability =
    Boolean(appointment.doctorUnavailable || appointment.refundEligible) &&
    appointment.status === "BOOKED" &&
    Boolean(onRequestReschedule);
  const canRefundForUnavailability =
    Boolean(appointment.refundEligible) &&
    appointment.status === "BOOKED" &&
    appointment.examFee.status === "PAID" &&
    Boolean(onRequestRefund);
  const visitHref = visitHrefOf(appointment.visitId);
  if (
    !canPay &&
    !canCancel &&
    !canRescheduleForUnavailability &&
    !canRefundForUnavailability &&
    !visitHref
  )
    return null;

  return (
    <div className="flex flex-wrap items-center gap-3">
      {visitHref ? (
        <Link
          className={cn(publicButtonClass("primary"), "w-full sm:w-auto")}
          href={visitHref}
        >
          Xem tiến độ lượt khám
        </Link>
      ) : null}
      {canRescheduleForUnavailability ? (
        <button
          className={cn(
            publicButtonClass("primary"),
            "min-w-48 flex-1 sm:flex-none",
          )}
          onClick={onRequestReschedule}
          type="button"
        >
          Đổi lịch hẹn
        </button>
      ) : null}
      {canRefundForUnavailability ? (
        <button
          className={cn(
            publicButtonClass("secondary"),
            "min-w-40 flex-1 sm:flex-none",
          )}
          onClick={onRequestRefund}
          type="button"
        >
          Hoàn tiền
        </button>
      ) : null}
      {canPay ? (
        <button
          className={cn(
            publicButtonClass("primary"),
            "min-w-48 flex-1 sm:flex-none",
          )}
          onClick={() => setTermsOpen(true)}
          type="button"
        >
          Thanh toán trực tuyến
        </button>
      ) : null}
      {canCancel ? (
        <button
          className={cn(
            publicButtonClass("secondary"),
            "border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive",
            canPay ? "shrink-0" : "w-full sm:w-auto",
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
