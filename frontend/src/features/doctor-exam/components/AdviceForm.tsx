"use client";

import { useEffect, useState } from "react";
import { AdminFormField } from "@/components/admin/AdminFormField";
import { FieldError } from "@/components/admin/FieldError";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { todayIsoDate } from "@/lib/format/formatDate";
import type { TreatmentDirection } from "@/lib/domain/injuryLabels";
import { ADVICE_FIELD_DIRECTION } from "../schema/adviceDirectionRules";
import { getDoctorExamApi } from "../api/doctorExamApi";
import { useAsyncAction } from "../hooks/useAsyncAction";
import { CLINICAL_TEXT_MAX_LENGTH } from "../schema/examinationRules";
import {
  followUpOffsetDate,
  isChangedPastFollowUpDate,
} from "../schema/followUpDateRules";
import type { Advice, AdviceInput } from "../types/doctorExam";
import { CharacterLimitHint } from "./CharacterLimitHint";
import { FormSection } from "./FormSection";

// Lời dặn sau khám (UC42 / BR-63): chăm sóc tại nhà, vận động, phục hồi, dấu hiệu cần quay lại,
// đề xuất tái khám và mốc ngày tái khám dự kiến (chỉ ngày, không đặt slot) để hệ thống nhắc hẹn.

type TextAdviceKey =
  | "homeCareAdvice"
  | "activityAdvice"
  | "rehabilitationAdvice"
  | "warningSigns"
  | "followUpRecommendation";

const FIELDS: Array<{ key: TextAdviceKey; label: string; rows: number }> = [
  { key: "homeCareAdvice", label: "Chăm sóc tại nhà", rows: 3 },
  { key: "activityAdvice", label: "Vận động và sinh hoạt", rows: 2 },
  { key: "rehabilitationAdvice", label: "Phục hồi chức năng", rows: 2 },
  { key: "warningSigns", label: "Dấu hiệu cần quay lại khám", rows: 2 },
  { key: "followUpRecommendation", label: "Đề xuất tái khám", rows: 2 },
];

// Ô lời dặn gắn với một hướng điều trị chọn ở tab Khám bệnh (xem adviceDirectionRules); chỉ hiện khi hướng đó được chọn.
// Các ô còn lại (vận động, dấu hiệu quay lại, đề xuất tái khám, ngày hẹn) luôn hiện.
const FIELD_DIRECTION: Partial<Record<TextAdviceKey, TreatmentDirection>> =
  ADVICE_FIELD_DIRECTION;

const QUICK_OFFSETS: Array<{ label: string; days?: number; months?: number }> =
  [
    { label: "+2 tuần", days: 14 },
    { label: "+1 tháng", months: 1 },
    { label: "+3 tháng", months: 3 },
    { label: "+4 tháng", months: 4 },
  ];

const EMPTY: AdviceInput = {
  homeCareAdvice: "",
  activityAdvice: "",
  rehabilitationAdvice: "",
  warningSigns: "",
  followUpRecommendation: "",
  followUpDate: "",
};

export type AdviceSummary = {
  date: string;
  hasAdvice: boolean;
  unsaved: boolean;
};

export function AdviceForm({
  visitId,
  initial,
  disabled,
  disabledReason,
  treatmentDirections,
  onSaved,
  onSummaryChange,
}: {
  visitId: string;
  initial: Advice | null;
  disabled: boolean;
  disabledReason?: string;
  /** Hướng điều trị đã lưu ở tab Khám bệnh; null/undefined (chưa có ghi nhận khám) thì hiện đủ các ô. */
  treatmentDirections?: string[] | null;
  onSaved: () => void;
  onSummaryChange?: (summary: AdviceSummary) => void;
}) {
  const [value, setValue] = useState<AdviceInput>(() => ({
    ...EMPTY,
    ...(initial
      ? {
          homeCareAdvice: initial.homeCareAdvice,
          activityAdvice: initial.activityAdvice,
          rehabilitationAdvice: initial.rehabilitationAdvice,
          warningSigns: initial.warningSigns,
          followUpRecommendation: initial.followUpRecommendation,
          followUpDate: initial.followUpDate ?? "",
        }
      : {}),
  }));
  const [dateError, setDateError] = useState<string>();
  const { pending, run } = useAsyncAction();
  // Ô đã có nội dung đã lưu luôn hiện để không giấu lời dặn (vẫn nằm trong phiếu kết quả); xét theo bản đã lưu
  // để ô không biến mất giữa lúc bác sĩ đang xóa chữ.
  const visibleFields = FIELDS.filter(({ key }) => {
    const direction = FIELD_DIRECTION[key];
    return (
      !direction ||
      !treatmentDirections ||
      treatmentDirections.includes(direction) ||
      (initial?.[key] ?? "").trim() !== ""
    );
  });
  const hasHiddenFields = visibleFields.length < FIELDS.length;
  const empty =
    FIELDS.every(({ key }) => !value[key].trim()) &&
    !(value.followUpDate ?? "").trim();
  // Lời dặn đã lưu được phép xóa trắng (ví dụ để bỏ chọn một hướng điều trị ở tab Khám bệnh).
  const hadSavedAdvice =
    !!initial &&
    (FIELDS.some(({ key }) => initial[key].trim() !== "") ||
      !!initial.followUpDate);

  const date = value.followUpDate ?? "";
  const unsaved =
    date !== (initial?.followUpDate ?? "") ||
    FIELDS.some(
      ({ key }) => value[key].trim() !== (initial?.[key] ?? "").trim(),
    );

  useEffect(() => {
    onSummaryChange?.({ date, hasAdvice: !empty, unsaved });
  }, [onSummaryChange, date, empty, unsaved]);

  async function save() {
    // Chỉ chặn khi người dùng đổi sang một ngày đã qua; ngày cũ đã lưu thì giữ nguyên được.
    if (
      isChangedPastFollowUpDate(
        value.followUpDate ?? "",
        initial?.followUpDate ?? "",
        todayIsoDate(),
      )
    ) {
      setDateError("Ngày tái khám không được ở quá khứ.");
      return;
    }
    setDateError(undefined);
    const saved = await run(
      () => getDoctorExamApi().saveAdvice(visitId, value),
      "MSG-44",
    );
    if (saved) onSaved();
  }

  return (
    <FormSection
      title="Hướng điều trị và lời dặn"
      description="Lời dặn và mốc ngày tái khám dự kiến được đưa vào phiếu kết quả và dùng để nhắc hẹn bệnh nhân khi hoàn tất lượt khám."
      disabled={disabled || pending}
    >
      <div className="grid gap-4 lg:grid-cols-2">
        {visibleFields.map(({ key, label, rows }) => (
          <AdminFormField key={key} id={`advice-${key}`} label={label}>
            <Textarea
              id={`advice-${key}`}
              rows={rows}
              maxLength={CLINICAL_TEXT_MAX_LENGTH}
              value={value[key]}
              onChange={(e) =>
                setValue((current) => ({ ...current, [key]: e.target.value }))
              }
            />
            <CharacterLimitHint
              value={value[key]}
              max={CLINICAL_TEXT_MAX_LENGTH}
            />
          </AdminFormField>
        ))}
        <AdminFormField
          id="advice-followUpDate"
          label="Ngày tái khám dự kiến"
          hint="Chỉ ghi mốc ngày (không đặt giờ khám). Hệ thống sẽ nhắc bệnh nhân đặt lịch khi gần đến hẹn."
        >
          <div className="space-y-2">
            <Input
              id="advice-followUpDate"
              type="date"
              min={todayIsoDate()}
              aria-invalid={!!dateError}
              value={value.followUpDate ?? ""}
              onChange={(e) => {
                setDateError(undefined);
                setValue((current) => ({
                  ...current,
                  followUpDate: e.target.value,
                }));
              }}
            />
            <FieldError message={dateError} />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_OFFSETS.map((offset) => (
                <Button
                  key={offset.label}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled || pending}
                  onClick={() =>
                    setValue((current) => ({
                      ...current,
                      followUpDate: followUpOffsetDate(todayIsoDate(), offset),
                    }))
                  }
                >
                  {offset.label}
                </Button>
              ))}
              {value.followUpDate ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={disabled || pending}
                  onClick={() =>
                    setValue((current) => ({ ...current, followUpDate: "" }))
                  }
                >
                  Xóa ngày
                </Button>
              ) : null}
            </div>
          </div>
        </AdminFormField>
      </div>
      {hasHiddenFields ? (
        <p className="text-sm text-muted-foreground">
          Các ô Chăm sóc tại nhà và Phục hồi chức năng chỉ hiện khi chọn hướng
          điều trị tương ứng ở tab Khám bệnh.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {disabledReason ? (
          <p className="mr-auto text-sm text-muted-foreground">
            {disabledReason}
          </p>
        ) : null}
        <Button
          type="button"
          disabled={disabled || pending || (empty && !hadSavedAdvice)}
          onClick={() => void save()}
        >
          {pending ? "Đang lưu..." : "Lưu lời dặn"}
        </Button>
      </div>
    </FormSection>
  );
}
