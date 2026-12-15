"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { messageFromError } from "@/lib/messages/appMessages";
import { confirmRefundReceipt } from "../../api/patientAppointmentLiveApi";
import type { RefundMethod } from "../../types/patientAppointment";

/**
 * Phòng khám đã ghi nhận hoàn tiền (chuyển khoản hoặc đưa tại quầy): bệnh nhân xác nhận đã nhận hoặc
 * báo chưa nhận được (BE báo cho admin kiểm tra). Phản hồi xong thì màn cha tải lại để hiện trạng thái.
 */
export function PatientRefundReceiptPrompt({
  appointmentId,
  method,
  onResponded,
}: {
  appointmentId: string;
  method: RefundMethod;
  onResponded: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function respond(received: boolean) {
    setBusy(true);
    setError("");
    try {
      await confirmRefundReceipt(appointmentId, received);
      await onResponded();
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Xác nhận nhận tiền hoàn"
      className="space-y-3 rounded-xl border border-primary/25 bg-primary/5 p-4"
    >
      <p className="text-base font-medium text-foreground">
        {method === "COUNTER"
          ? "Bạn đã nhận được tiền hoàn tại phòng khám chưa?"
          : "Bạn đã nhận được tiền hoàn trong tài khoản chưa?"}
      </p>
      <p className="text-sm text-muted-foreground">
        Nếu bạn không phản hồi trong vòng 72 giờ kể từ khi phòng khám xác nhận
        hoàn tiền, hệ thống sẽ tự động ghi nhận bạn đã nhận được tiền.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          className="h-11"
          disabled={busy}
          onClick={() => void respond(true)}
        >
          Đã nhận được tiền
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={busy}
          onClick={() => void respond(false)}
        >
          Chưa nhận được
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}
