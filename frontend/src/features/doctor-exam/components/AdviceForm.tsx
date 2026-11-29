"use client";

import { useState } from "react";
import { AdminFormField } from "@/components/admin/AdminFormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getDoctorExamApi } from "../api/doctorExamApi";
import { useAsyncAction } from "../hooks/useAsyncAction";
import type { Advice, AdviceInput } from "../types/doctorExam";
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

const QUICK_OFFSETS: Array<{ label: string; days?: number; months?: number }> = [
  { label: "+2 tuần", days: 14 },
  { label: "+1 tháng", months: 1 },
  { label: "+3 tháng", months: 3 },
  { label: "+4 tháng", months: 4 },
];

function computeOffsetDate(offset: { days?: number; months?: number }): string {
  const now = new Date();
  if (offset.days) now.setDate(now.getDate() + offset.days);
  if (offset.months) now.setMonth(now.getMonth() + offset.months);
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const EMPTY: AdviceInput = {
  homeCareAdvice: "",
  activityAdvice: "",
  rehabilitationAdvice: "",
  warningSigns: "",
  followUpRecommendation: "",
  followUpDate: "",
};

export function AdviceForm({
  visitId,
  initial,
  disabled,
  disabledReason,
  onSaved,
}: {
  visitId: string;
  initial: Advice | null;
  disabled: boolean;
  disabledReason?: string;
  onSaved: () => void;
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
  const { pending, run } = useAsyncAction();
  const empty =
    FIELDS.every(({ key }) => !value[key].trim()) &&
    !(value.followUpDate ?? "").trim();

  async function save() {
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
        {FIELDS.map(({ key, label, rows }) => (
          <AdminFormField key={key} id={`advice-${key}`} label={label}>
            <Textarea
              id={`advice-${key}`}
              rows={rows}
              value={value[key]}
              onChange={(e) =>
                setValue((current) => ({ ...current, [key]: e.target.value }))
              }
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
              value={value.followUpDate ?? ""}
              onChange={(e) =>
                setValue((current) => ({
                  ...current,
                  followUpDate: e.target.value,
                }))
              }
            />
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
                      followUpDate: computeOffsetDate(offset),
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
      <div className="flex flex-wrap items-center justify-end gap-3">
        {disabledReason ? (
          <p className="mr-auto text-sm text-muted-foreground">
            {disabledReason}
          </p>
        ) : null}
        <Button
          type="button"
          disabled={disabled || pending || empty}
          onClick={() => void save()}
        >
          {pending ? "Đang lưu..." : "Lưu lời dặn"}
        </Button>
      </div>
    </FormSection>
  );
}
