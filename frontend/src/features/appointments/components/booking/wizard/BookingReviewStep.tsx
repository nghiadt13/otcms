"use client";

import type { ComponentType } from "react";
import {
  CalendarClock,
  Info,
  Mail,
  Stethoscope,
  UserCheck,
  UserRound,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrencyVnd } from "@/lib/format/formatCurrencyVnd";
import { longStartLabel } from "../../../schema/bookingTime";
import type { WizardStepKey } from "../../../schema/bookingWizard";

// Bước 4: gom lại mọi lựa chọn của ba bước trước để người dùng đối chiếu một lần. Mỗi dòng có
// "Sửa" đưa về đúng bước chứa lựa chọn đó. Giá là giá BE trả, FE không tính lại.

function ReviewRow({
  icon: Icon,
  label,
  value,
  highlight = false,
  editStep,
  onGoTo,
}: {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  value: string;
  highlight?: boolean;
  editStep: WizardStepKey;
  onGoTo: (step: WizardStepKey) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 py-3">
      <div className="flex min-w-0 items-start gap-3">
        <Icon
          className="mt-0.5 size-4 shrink-0 text-primary"
          aria-hidden={true}
        />
        <div className="grid min-w-0 gap-0.5 sm:grid-cols-[8.5rem_1fr] sm:items-baseline sm:gap-x-3">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd
            className={
              highlight
                ? "min-w-0 break-words text-base font-semibold text-foreground"
                : "min-w-0 break-words text-base font-medium text-foreground"
            }
          >
            {value}
          </dd>
        </div>
      </div>
      <Button
        type="button"
        variant="link"
        className="h-auto min-h-11 shrink-0 px-1 text-base sm:min-h-0"
        aria-label={`Sửa ${label.toLowerCase()}`}
        onClick={() => onGoTo(editStep)}
      >
        Sửa
      </Button>
    </div>
  );
}

const IMPORTANT_NOTES = [
  "Vui lòng có mặt trước 15 phút so với giờ hẹn.",
  "Mang theo CCCD/hộ chiếu và thẻ BHYT (nếu có).",
  "Có thể tự hủy lịch trước 2 giờ so với giờ khám.",
  "Tuân thủ hướng dẫn và quy định của phòng khám.",
] as const;

/** Khớp giới hạn của backend (`purpose` tối đa 1002 ký tự). */
export const PURPOSE_MAX_LENGTH = 1000;

export function BookingReviewStep({
  accountEmail,
  patientLabel,
  serviceName,
  price,
  startAt,
  doctorName,
  purpose,
  onPurposeChange,
  onGoTo,
}: {
  /** null khi chưa đọc được tài khoản: bỏ dòng này. */
  accountEmail: string | null;
  patientLabel: string;
  serviceName: string;
  price: number;
  startAt: string | null;
  doctorName: string | null;
  purpose: string;
  onPurposeChange: (value: string) => void;
  onGoTo: (step: WizardStepKey) => void;
}) {
  return (
    <div className="grid gap-5">
      <dl className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-secondary/25">
        {accountEmail ? (
          <ReviewRow
            icon={Mail}
            label="Tài khoản"
            value={accountEmail}
            editStep="account"
            onGoTo={onGoTo}
          />
        ) : null}
        <ReviewRow
          icon={UserRound}
          label="Người khám"
          value={patientLabel}
          editStep="patient"
          onGoTo={onGoTo}
        />
        <ReviewRow
          icon={Stethoscope}
          label="Dịch vụ"
          value={serviceName}
          editStep="schedule"
          onGoTo={onGoTo}
        />
        <ReviewRow
          icon={CalendarClock}
          label="Thời gian"
          value={startAt ? longStartLabel(startAt) : "Chưa chọn giờ"}
          highlight
          editStep="schedule"
          onGoTo={onGoTo}
        />
        <ReviewRow
          icon={UserCheck}
          label="Bác sĩ"
          value={doctorName ?? "Chưa chọn bác sĩ"}
          editStep="schedule"
          onGoTo={onGoTo}
        />
        <div className="flex items-center justify-between gap-4 bg-secondary/70 px-4 py-3.5">
          <dt className="flex items-center gap-2 text-base font-medium text-foreground">
            <Wallet className="size-4 shrink-0 text-primary" aria-hidden />
            <span>Phí khám</span>
          </dt>
          <dd className="text-xl font-bold tabular-nums text-primary">
            {formatCurrencyVnd(price)}
          </dd>
        </div>
      </dl>

      <div className="grid gap-2">
        <Label htmlFor="booking-purpose" className="text-base font-medium">
          Lý do khám
        </Label>
        <Textarea
          id="booking-purpose"
          value={purpose}
          maxLength={PURPOSE_MAX_LENGTH}
          rows={3}
          required
          placeholder="Ví dụ: đau gối phải 2 tuần, đau khi lên xuống cầu thang"
          className="min-h-24 text-base"
          aria-describedby="booking-purpose-count"
          onChange={(event) => onPurposeChange(event.target.value)}
        />
        <p
          id="booking-purpose-count"
          className="text-right text-sm tabular-nums text-muted-foreground"
        >
          {purpose.length}/{PURPOSE_MAX_LENGTH}
        </p>
      </div>

      <aside
        aria-labelledby="booking-important-notes"
        className="rounded-xl border border-warning/25 bg-warning-soft p-4 text-warning"
      >
        <div className="flex items-center gap-2">
          <Info className="size-5 shrink-0" aria-hidden />
          <h3 id="booking-important-notes" className="text-base font-semibold">
            Lưu ý quan trọng
          </h3>
        </div>
        <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
          {IMPORTANT_NOTES.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
