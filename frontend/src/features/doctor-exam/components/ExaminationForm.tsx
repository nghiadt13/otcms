"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { AdminFormField } from "@/components/admin/AdminFormField";
import { FieldError } from "@/components/admin/FieldError";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/apiError";
import { notifyError } from "@/lib/messages/notify";
import { doctorVisitHref } from "@/lib/routes/doctorRoutes";
import { getDoctorExamApi } from "../api/doctorExamApi";
import { useAsyncAction } from "../hooks/useAsyncAction";
import {
  CLINICAL_TEXT_MAX_LENGTH,
  primaryDiagnosis,
  toExaminationInput,
  validateForCompletion,
  type ExaminationField,
} from "../schema/examinationRules";
import type { IcdEntry } from "../schema/icd10Catalog";
import type { TreatmentDirection } from "@/lib/domain/injuryLabels";
import type { Examination, ExaminationInput } from "../types/doctorExam";
import { CharacterLimitHint } from "./CharacterLimitHint";
import { FormSection } from "./FormSection";
import { IcdDiagnosisPicker } from "./IcdDiagnosisPicker";
import { InjuryFields } from "./InjuryFields";

// Form ghi nhận khám (UC37): lý do, triệu chứng, phát hiện khi khám, chấn thương, hướng điều trị (UC42), chẩn đoán ICD-10.
// Lưu nháp không đòi gì (AF1); "Hoàn thành ghi nhận" cần đủ trường và đúng một chẩn đoán chính.

const STATUS_LABEL = {
  DRAFT: ["info", "Bản nháp"],
  COMPLETED: ["success", "Đã hoàn thành"],
} as const;

const TEXT_FIELDS = [
  "reasonForVisit",
  "symptoms",
  "examinationFindings",
  "injuryBodySite",
  "injurySide",
  "injuryMechanism",
  "injuryDescription",
] as const;

export type ExaminationSummary = {
  reason: string;
  diagnosis: string;
  unsaved: boolean;
};

export function ExaminationForm({
  visitId,
  initial,
  locked,
  refreshing = false,
  aside,
  lockedDirections,
  onSaved,
  onSummaryChange,
}: {
  visitId: string;
  initial: Examination;
  /** Lượt khám đã hoàn tất: chỉ xem (sửa kết quả đi qua tab Hoàn tất). */
  locked: boolean;
  refreshing?: boolean;
  /** Khối phụ dưới ô chẩn đoán, ví dụ kết quả cận lâm sàng đã có. */
  aside?: ReactNode;
  /** Hướng điều trị không được bỏ chọn vì lời dặn tương ứng đã có nội dung. */
  lockedDirections?: readonly TreatmentDirection[];
  onSaved: () => void;
  onSummaryChange?: (summary: ExaminationSummary) => void;
}) {
  const [input, setInput] = useState<ExaminationInput>(
    toExaminationInput(initial),
  );
  const [errors, setErrors] = useState<
    Partial<Record<ExaminationField, string>>
  >({});
  const [icdEntries, setIcdEntries] = useState<IcdEntry[]>([]);
  const { pending, run } = useAsyncAction();
  const reason = input.reasonForVisit.trim();
  const code = primaryDiagnosis(input.diagnoses)?.code.toUpperCase();
  const diagnosisName = icdEntries.find((entry) => entry.code === code)?.name;
  const diagnosis = diagnosisName ? `${code} – ${diagnosisName}` : (code ?? "");
  const directions = input.treatmentDirections ?? [];
  const savedDirections = initial.treatmentDirections ?? [];
  const unsaved =
    TEXT_FIELDS.some(
      (field) => (input[field] ?? "").trim() !== (initial[field] ?? "").trim(),
    ) ||
    directions.length !== savedDirections.length ||
    directions.some((direction) => !savedDirections.includes(direction)) ||
    input.diagnoses.length !== initial.diagnoses.length ||
    input.diagnoses.some(
      ({ code, type }) =>
        !initial.diagnoses.some(
          (saved) =>
            saved.code.toUpperCase() === code.toUpperCase() &&
            saved.type === type,
        ),
    );

  useEffect(() => {
    onSummaryChange?.({ reason, diagnosis, unsaved });
  }, [onSummaryChange, reason, diagnosis, unsaved]);
  const set = <K extends keyof ExaminationInput>(
    key: K,
    value: ExaminationInput[K],
  ) => {
    setInput((current) => ({ ...current, [key]: value }));
    if (key in errors)
      setErrors((current) => ({ ...current, [key]: undefined }));
  };

  async function save(mode: "draft" | "complete") {
    if (mode === "complete") {
      const found = validateForCompletion(input);
      setErrors(found);
      if (Object.keys(found).length) {
        notifyError(new ApiError(400, { code: "MSG-39" }));
        return;
      }
    }
    const saved = await run(
      () => getDoctorExamApi().saveExamination(visitId, input, mode),
      "MSG-44",
    );
    if (saved) onSaved();
  }

  const status = initial.status && STATUS_LABEL[initial.status];
  const examinationCompleted = initial.status === "COMPLETED";
  const readOnly = locked || examinationCompleted || pending || refreshing;

  return (
    <form
      className="space-y-6"
      // Chỉ nút "Hoàn thành" mới hoàn thành khám; Enter trong ô một dòng không được kích hoạt nó.
      onSubmit={(event) => event.preventDefault()}
    >
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          <FormSection disabled={readOnly} title="Lý do và triệu chứng">
            <AdminFormField id="reason" label="Lý do bệnh nhân đến khám">
              <Textarea
                id="reason"
                rows={2}
                maxLength={CLINICAL_TEXT_MAX_LENGTH}
                aria-required="true"
                value={input.reasonForVisit}
                aria-invalid={!!errors.reasonForVisit}
                onChange={(e) => set("reasonForVisit", e.target.value)}
              />
              <CharacterLimitHint
                value={input.reasonForVisit}
                max={CLINICAL_TEXT_MAX_LENGTH}
              />
              <FieldError message={errors.reasonForVisit} />
            </AdminFormField>
            <AdminFormField id="symptoms" label="Triệu chứng">
              <Textarea
                id="symptoms"
                rows={3}
                maxLength={CLINICAL_TEXT_MAX_LENGTH}
                aria-required="true"
                value={input.symptoms}
                aria-invalid={!!errors.symptoms}
                onChange={(e) => set("symptoms", e.target.value)}
              />
              <CharacterLimitHint
                value={input.symptoms}
                max={CLINICAL_TEXT_MAX_LENGTH}
              />
              <FieldError message={errors.symptoms} />
            </AdminFormField>
          </FormSection>

          <FormSection disabled={readOnly} title="Khám lâm sàng">
            <AdminFormField id="findings" label="Phát hiện khi khám">
              <Textarea
                id="findings"
                rows={4}
                maxLength={CLINICAL_TEXT_MAX_LENGTH}
                aria-required="true"
                value={input.examinationFindings}
                aria-invalid={!!errors.examinationFindings}
                onChange={(e) => set("examinationFindings", e.target.value)}
              />
              <CharacterLimitHint
                value={input.examinationFindings}
                max={CLINICAL_TEXT_MAX_LENGTH}
              />
              <FieldError message={errors.examinationFindings} />
            </AdminFormField>
            <InjuryFields
              input={input}
              errors={errors}
              onSet={set}
              disabled={readOnly}
              lockedDirections={lockedDirections}
            />
          </FormSection>
        </div>

        <div className="space-y-6">
          <FormSection
            disabled={readOnly}
            title="Chẩn đoán ICD-10"
            description="Danh mục nhóm M (cơ xương khớp) và S (chấn thương)."
          >
            <IcdDiagnosisPicker
              value={input.diagnoses}
              onChange={(next) => set("diagnoses", next)}
              error={errors.diagnoses}
              disabled={readOnly}
              onCatalogLoaded={onSummaryChange ? setIcdEntries : undefined}
            />
          </FormSection>
          {aside}
        </div>
      </div>

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
        {status ? (
          <StatusBadge tone={status[0]}>{status[1]}</StatusBadge>
        ) : (
          <StatusBadge tone="neutral">Chưa ghi nhận</StatusBadge>
        )}
        {locked ? (
          <p className="text-sm text-muted-foreground">
            Lượt khám đã hoàn tất. Sửa kết quả ở tab Hoàn tất lượt khám.
          </p>
        ) : examinationCompleted ? (
          <p className="text-sm text-muted-foreground">
            Ghi nhận khám đã hoàn thành và được khóa, không thể chỉnh sửa.
          </p>
        ) : null}
        <div className="ml-auto flex gap-2">
          {examinationCompleted && !locked ? (
            <Link
              href={doctorVisitHref(visitId, "paraclinical")}
              className={buttonVariants()}
            >
              Tiếp tục: Cận lâm sàng
              <ArrowRight aria-hidden />
            </Link>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={readOnly}
                onClick={() => void save("draft")}
              >
                Lưu nháp
              </Button>
              <Button
                type="button"
                disabled={readOnly}
                onClick={() => void save("complete")}
              >
                {pending ? "Đang lưu..." : "Hoàn thành ghi nhận khám"}
              </Button>
            </>
          )}
        </div>
      </div>
    </form>
  );
}
