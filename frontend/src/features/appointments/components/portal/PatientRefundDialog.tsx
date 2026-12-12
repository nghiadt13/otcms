"use client";

import { useState, type ReactNode } from "react";
import { Building2, ChevronRight, Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addDays, formatDate, todayIsoDate } from "@/lib/format/formatDate";
import { messageFromError } from "@/lib/messages/appMessages";
import { requestUnavailabilityRefund } from "../../api/patientAppointmentLiveApi";
import { validatePatientRefundDate } from "../../schema/patientRefundForm";
import { PatientBankRefundForm } from "./PatientBankRefundForm";

type Step = "choose" | "COUNTER" | "BANK_TRANSFER";

const STEP_TEXT: Record<Step, { title: string; description: string }> = {
  choose: {
    title: "Chọn cách nhận hoàn tiền",
    description:
      "Bác sĩ không thể khám theo lịch hẹn. Vui lòng chọn cách bạn muốn nhận lại phí khám đã thanh toán.",
  },
  COUNTER: {
    title: "Chọn ngày đến nhận hoàn tiền",
    description:
      "Vui lòng chọn ngày đến phòng khám để nhận lại tiền (từ ngày mai, trừ Thứ 7 và Chủ nhật).",
  },
  BANK_TRANSFER: {
    title: "Nhận hoàn tiền bằng chuyển khoản",
    description:
      "Nhập tài khoản nhận tiền. Để bảo vệ bạn, phòng khám gửi mã xác minh tới email của tài khoản trước khi ghi nhận.",
  },
};

/**
 * Hộp thoại hoàn tiền khi bác sĩ không khám được: chọn nhận tại phòng khám (chọn ngày) hoặc nhận
 * bằng chuyển khoản (xác minh OTP qua email). Màn cha chỉ mount khi mở, nên mỗi lần mở là form mới.
 */
export function PatientRefundDialog({
  appointmentId,
  onClose,
  onSubmitted,
}: {
  appointmentId: string;
  onClose: () => void;
  /** Gọi khi BE đã ghi nhận yêu cầu, kèm câu thông báo cho bệnh nhân. */
  onSubmitted: (notice: string) => void;
}) {
  const [step, setStep] = useState<Step>("choose");
  const [busy, setBusy] = useState(false);
  const text = STEP_TEXT[step];

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{text.title}</DialogTitle>
          <DialogDescription>{text.description}</DialogDescription>
        </DialogHeader>
        {step === "choose" ? (
          <>
            <div className="grid gap-3 py-2">
              <MethodButton
                icon={<Building2 aria-hidden className="size-5" />}
                label="Nhận tại phòng khám"
                hint="Đến quầy lễ tân vào ngày bạn chọn để nhận tiền mặt."
                onClick={() => setStep("COUNTER")}
              />
              <MethodButton
                icon={<Landmark aria-hidden className="size-5" />}
                label="Nhận bằng chuyển khoản"
                hint="Phòng khám chuyển tiền vào tài khoản ngân hàng của bạn."
                onClick={() => setStep("BANK_TRANSFER")}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Đóng
              </Button>
            </DialogFooter>
          </>
        ) : step === "COUNTER" ? (
          <CounterRefundForm
            appointmentId={appointmentId}
            onBack={() => setStep("choose")}
            onBusyChange={setBusy}
            onSubmitted={onSubmitted}
          />
        ) : (
          <PatientBankRefundForm
            appointmentId={appointmentId}
            onBack={() => setStep("choose")}
            onBusyChange={setBusy}
            onSubmitted={onSubmitted}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function MethodButton({
  icon,
  label,
  hint,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary hover:bg-primary/5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-foreground">
          {label}
        </span>
        <span className="block text-sm text-muted-foreground">{hint}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
    </button>
  );
}

function CounterRefundForm({
  appointmentId,
  onBack,
  onBusyChange,
  onSubmitted,
}: {
  appointmentId: string;
  onBack: () => void;
  onBusyChange: (busy: boolean) => void;
  onSubmitted: (notice: string) => void;
}) {
  const [refundDate, setRefundDate] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    const invalid = validatePatientRefundDate(refundDate);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    onBusyChange(true);
    setError("");
    try {
      await requestUnavailabilityRefund(appointmentId, {
        method: "COUNTER",
        refundDate,
      });
      onSubmitted(
        `Đã xác nhận yêu cầu hoàn tiền. Vui lòng đến phòng khám vào ngày ${formatDate(refundDate)} để nhận lại tiền.`,
      );
    } catch (cause) {
      setError(messageFromError(cause));
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  return (
    <>
      <div className="space-y-1.5 py-2">
        <Label htmlFor="refund-date">Ngày đến nhận tiền</Label>
        <Input
          id="refund-date"
          type="date"
          min={addDays(todayIsoDate(), 1)}
          value={refundDate}
          disabled={busy}
          aria-invalid={Boolean(error)}
          onChange={(event) => {
            setRefundDate(event.target.value);
            setError("");
          }}
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onBack}
        >
          Quay lại
        </Button>
        <Button type="button" disabled={busy} onClick={() => void submit()}>
          {busy ? "Đang xác nhận..." : "Xác nhận hoàn tiền"}
        </Button>
      </DialogFooter>
    </>
  );
}
