"use client";

import { useCallback, useState } from "react";
import { AdminFormField } from "@/components/admin/AdminFormField";
import { FieldError } from "@/components/admin/FieldError";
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
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/apiError";
import { useAdminRemoteData } from "@/hooks/useAdminRemoteData";
import { todayIsoDate } from "@/lib/format/formatDate";
import { notifyError } from "@/lib/messages/notify";
import { getDoctorExamApi } from "../api/doctorExamApi";
import { getAmendableResult } from "../api/doctorExamLiveResultSheets";
import {
  PRESCRIPTION_MAX_LENGTHS,
  prescriptionItems,
  prescriptionLengthWarning,
} from "../schema/prescription";
import { useAsyncAction } from "../hooks/useAsyncAction";
import {
  CLINICAL_TEXT_MAX_LENGTH,
  toExaminationInput,
  validateForCompletion,
  type ExaminationField,
} from "../schema/examinationRules";
import {
  ADVICE_FIELD_DIRECTION,
  directionsLockedByAdvice,
} from "../schema/adviceDirectionRules";
import { isChangedPastFollowUpDate } from "../schema/followUpDateRules";
import type {
  AdviceInput,
  AmendChanges,
  ExaminationInput,
  PrescriptionLine,
} from "../types/doctorExam";
import { CharacterLimitHint } from "./CharacterLimitHint";
import { DoctorLoadState } from "./DoctorLoadState";
import { FormSection } from "./FormSection";
import { IcdDiagnosisPicker } from "./IcdDiagnosisPicker";
import { InjuryFields } from "./InjuryFields";

type AmendErrorKey = ExaminationField | "reason" | "followUpDate";
const sectionClass = "rounded-xl p-3 sm:p-4";

// UC38: bác sĩ phụ trách sửa chẩn đoán, phát hiện khám hoặc lời dặn của lượt đã hoàn tất. Lý do bắt buộc
// (BR-47, MSG-39); BE giữ giá trị cũ trong nhật ký và sinh phiên bản phiếu mới (MSG-76).

type TextAdviceKey =
  | "homeCareAdvice"
  | "activityAdvice"
  | "rehabilitationAdvice"
  | "warningSigns"
  | "followUpRecommendation";

const ADVICE_FIELDS: Array<{ key: TextAdviceKey; label: string }> = [
  { key: "homeCareAdvice", label: "Chăm sóc tại nhà" },
  { key: "activityAdvice", label: "Vận động và sinh hoạt" },
  { key: "rehabilitationAdvice", label: "Phục hồi chức năng" },
  { key: "warningSigns", label: "Dấu hiệu cần quay lại khám" },
  { key: "followUpRecommendation", label: "Đề xuất tái khám" },
];

/** Ô lời dặn gắn với hướng điều trị chưa được chọn và còn trống thì không nhập được. */
function isAdviceFieldClosed(
  key: TextAdviceKey,
  text: string,
  chosenDirections: readonly string[],
) {
  const direction = (
    ADVICE_FIELD_DIRECTION as Partial<Record<TextAdviceKey, string>>
  )[key];
  return !!direction && !chosenDirections.includes(direction) && !text.trim();
}

const adviceOf = (value: AdviceInput): AdviceInput => ({
  homeCareAdvice: value.homeCareAdvice,
  activityAdvice: value.activityAdvice,
  rehabilitationAdvice: value.rehabilitationAdvice,
  warningSigns: value.warningSigns,
  followUpRecommendation: value.followUpRecommendation,
  followUpDate: value.followUpDate ?? "",
});

export function AmendResultDialog({
  visitId,
  open,
  onClose,
  onAmended,
}: {
  visitId: string;
  open: boolean;
  onClose: () => void;
  onAmended: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-1rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl motion-reduce:animate-none">
        <DialogHeader className="shrink-0 border-b bg-primary/5 py-4 pl-4 pr-12 sm:pl-5">
          <DialogTitle className="text-lg font-semibold leading-snug">
            Sửa kết quả khám
          </DialogTitle>
          <DialogDescription>
            Giá trị cũ được lưu trong nhật ký hoạt động. Hệ thống sinh phiên bản
            phiếu kết quả mới và thông báo cho bệnh nhân.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <AmendForm
            visitId={visitId}
            onClose={onClose}
            onAmended={onAmended}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function AmendFooter({
  onClose,
  pending = false,
  ready = true,
}: {
  onClose: () => void;
  pending?: boolean;
  ready?: boolean;
}) {
  return (
    <DialogFooter className="m-0 shrink-0 flex-row flex-wrap justify-end bg-card p-3 sm:px-5">
      <Button
        type="button"
        variant="outline"
        className="h-11"
        onClick={onClose}
      >
        Hủy
      </Button>
      <Button type="submit" className="h-11" disabled={pending || !ready}>
        {pending ? "Đang lưu..." : "Lưu sửa đổi"}
      </Button>
    </DialogFooter>
  );
}

function AmendForm({
  visitId,
  onClose,
  onAmended,
}: {
  visitId: string;
  onClose: () => void;
  onAmended: () => void;
}) {
  const current = useAdminRemoteData(
    useCallback((signal) => getAmendableResult(visitId, signal), [visitId]),
  );
  if (current.loading || current.error || !current.data)
    return (
      <>
        <div className="min-h-0 overflow-y-auto p-4 sm:px-5">
          <DoctorLoadState
            loading={current.loading}
            error={current.error}
            retry={current.refresh}
          />
        </div>
        <AmendFooter onClose={onClose} ready={false} />
      </>
    );
  return (
    <AmendFields
      visitId={visitId}
      initialExamination={toExaminationInput(current.data.examination)}
      initialAdvice={adviceOf(current.data.advice)}
      initialPrescription={current.data.prescriptionItems}
      onClose={onClose}
      onAmended={onAmended}
    />
  );
}

function AmendFields({
  visitId,
  initialExamination,
  initialAdvice,
  initialPrescription,
  onClose,
  onAmended,
}: {
  visitId: string;
  initialExamination: ExaminationInput;
  initialAdvice: AdviceInput;
  initialPrescription: PrescriptionLine[];
  onClose: () => void;
  onAmended: () => void;
}) {
  const [examination, setExamination] = useState(initialExamination);
  const [advice, setAdvice] = useState(initialAdvice);
  const [prescription, setPrescription] = useState(initialPrescription);
  const [prescriptionError, setPrescriptionError] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Partial<Record<AmendErrorKey, string>>>(
    {},
  );
  const { pending, run } = useAsyncAction();
  // Đồng bộ hai chiều ngay trong form: lời dặn có chữ thì khóa hướng điều trị đã chọn;
  // hướng chưa chọn thì khóa ô lời dặn còn trống (ô đã có chữ vẫn sửa/xóa được).
  const lockedDirections = directionsLockedByAdvice(advice);
  const chosenDirections = examination.treatmentDirections ?? [];

  const setExam = <K extends keyof ExaminationInput>(
    key: K,
    value: ExaminationInput[K],
  ) => setExamination((existing) => ({ ...existing, [key]: value }));

  async function submit() {
    const examChanged =
      JSON.stringify(examination) !== JSON.stringify(initialExamination);
    const prescriptionChanged =
      JSON.stringify(prescription) !== JSON.stringify(initialPrescription);
    const found: Partial<Record<AmendErrorKey, string>> = examChanged
      ? validateForCompletion(examination)
      : {};
    let items: PrescriptionLine[] | undefined;
    let invalidPrescription = false;
    setPrescriptionError("");
    if (prescriptionChanged) {
      // Báo đúng lỗi độ dài thay vì thông báo "nhập đủ" chung (giống PrescriptionForm).
      const lengthWarning = prescriptionLengthWarning(prescription);
      if (lengthWarning) {
        setPrescriptionError(lengthWarning);
        invalidPrescription = true;
      } else {
        try {
          items = prescriptionItems(prescription);
        } catch {
          setPrescriptionError(
            "Nhập đủ tên thuốc, liều dùng, tần suất và cách dùng cho mỗi dòng thuốc.",
          );
          invalidPrescription = true;
        }
      }
    }
    if (!reason.trim()) found.reason = "Nhập lý do sửa kết quả.";
    // Ngày tái khám đổi sang ngày đã qua thì chặn; ngày cũ giữ nguyên thì không chặn.
    if (
      isChangedPastFollowUpDate(
        advice.followUpDate ?? "",
        initialAdvice.followUpDate ?? "",
        todayIsoDate(),
      )
    )
      found.followUpDate = "Ngày tái khám không được ở quá khứ.";
    setErrors(found);
    if (Object.keys(found).length || invalidPrescription) {
      notifyError(new ApiError(400, { code: "MSG-39" }));
      return;
    }
    const changes: AmendChanges = {};
    if (examChanged) changes.examination = examination;
    if (JSON.stringify(advice) !== JSON.stringify(initialAdvice))
      changes.advice = advice;
    if (items) {
      // Đơn gốc có dòng lỗi thì không so được; coi như đã đổi và gửi dòng đã sửa.
      let baseline: PrescriptionLine[] | null = null;
      try {
        baseline = prescriptionItems(initialPrescription);
      } catch {
        baseline = null;
      }
      if (JSON.stringify(items) !== JSON.stringify(baseline))
        changes.prescription = { items };
    }
    if (!changes.examination && !changes.advice && !changes.prescription) {
      notifyError(new ApiError(400, { code: "MSG-39" }));
      return;
    }
    const done = await run(async () => {
      await getDoctorExamApi().amendResult(visitId, reason.trim(), changes);
      return true;
    }, "MSG-76");
    if (!done) return;
    onAmended();
    onClose();
  }

  return (
    <form
      className="flex min-h-0 flex-col"
      noValidate
      // Enter trong ô một dòng không được gửi sửa đổi ngay; chỉ nút "Lưu sửa đổi" mới gửi (C-01).
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target instanceof HTMLInputElement)
          event.preventDefault();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="min-h-0 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5">
        <fieldset disabled={pending} className="min-w-0 space-y-4">
          <FormSection
            title="Ghi nhận lâm sàng và chấn thương"
            className={sectionClass}
          >
            <AdminFormField id="amend-findings" label="Phát hiện khi khám">
              <Textarea
                id="amend-findings"
                rows={3}
                maxLength={CLINICAL_TEXT_MAX_LENGTH}
                value={examination.examinationFindings}
                aria-invalid={!!errors.examinationFindings}
                onChange={(e) => setExam("examinationFindings", e.target.value)}
              />
              <CharacterLimitHint
                value={examination.examinationFindings}
                max={CLINICAL_TEXT_MAX_LENGTH}
              />
              <FieldError message={errors.examinationFindings} />
            </AdminFormField>
            <AdminFormField
              id="amend-reason-visit"
              label="Lý do bệnh nhân đến khám"
            >
              <Textarea
                id="amend-reason-visit"
                rows={2}
                maxLength={CLINICAL_TEXT_MAX_LENGTH}
                value={examination.reasonForVisit}
                aria-invalid={!!errors.reasonForVisit}
                onChange={(e) => setExam("reasonForVisit", e.target.value)}
              />
              <CharacterLimitHint
                value={examination.reasonForVisit}
                max={CLINICAL_TEXT_MAX_LENGTH}
              />
              <FieldError message={errors.reasonForVisit} />
            </AdminFormField>
            <AdminFormField id="amend-symptoms" label="Triệu chứng">
              <Textarea
                id="amend-symptoms"
                rows={2}
                maxLength={CLINICAL_TEXT_MAX_LENGTH}
                value={examination.symptoms}
                aria-invalid={!!errors.symptoms}
                onChange={(e) => setExam("symptoms", e.target.value)}
              />
              <CharacterLimitHint
                value={examination.symptoms}
                max={CLINICAL_TEXT_MAX_LENGTH}
              />
              <FieldError message={errors.symptoms} />
            </AdminFormField>
            <InjuryFields
              idPrefix="amend-"
              input={examination}
              errors={errors}
              onSet={setExam}
              part="injury"
            />
          </FormSection>
          <FormSection
            title="Chẩn đoán và hướng điều trị"
            className={sectionClass}
          >
            <IcdDiagnosisPicker
              value={examination.diagnoses}
              onChange={(next) => setExam("diagnoses", next)}
              error={errors.diagnoses}
              disabled={pending}
            />
            <InjuryFields
              idPrefix="amend-"
              input={examination}
              errors={errors}
              onSet={setExam}
              lockedDirections={lockedDirections}
              part="directions"
            />
          </FormSection>
          <FormSection title="Lời dặn và tái khám" className={sectionClass}>
            {ADVICE_FIELDS.map(({ key, label }) => (
              <AdminFormField key={key} id={`amend-${key}`} label={label}>
                <Textarea
                  id={`amend-${key}`}
                  rows={2}
                  maxLength={CLINICAL_TEXT_MAX_LENGTH}
                  disabled={isAdviceFieldClosed(
                    key,
                    initialAdvice[key],
                    chosenDirections,
                  )}
                  value={advice[key]}
                  onChange={(e) =>
                    setAdvice((existing) => ({
                      ...existing,
                      [key]: e.target.value,
                    }))
                  }
                />
                <CharacterLimitHint
                  value={advice[key]}
                  max={CLINICAL_TEXT_MAX_LENGTH}
                />
              </AdminFormField>
            ))}
            <div className="max-w-xs">
              <AdminFormField
                id="amend-followUpDate"
                label="Ngày tái khám dự kiến"
              >
                <Input
                  id="amend-followUpDate"
                  type="date"
                  min={todayIsoDate()}
                  aria-invalid={!!errors.followUpDate}
                  value={advice.followUpDate ?? ""}
                  onChange={(e) =>
                    setAdvice((existing) => ({
                      ...existing,
                      followUpDate: e.target.value,
                    }))
                  }
                />
                <FieldError message={errors.followUpDate} />
              </AdminFormField>
            </div>
          </FormSection>
          <FormSection title="Đơn thuốc" className={sectionClass}>
            {initialPrescription.length > 0 ? (
              <>
                {prescription.map((line, index) => (
                  <div
                    key={index}
                    className="grid min-w-0 gap-3 rounded-lg border bg-muted/25 p-3 sm:grid-cols-2"
                  >
                    {(
                      [
                        ["medicine", "Tên thuốc"],
                        ["dose", "Liều dùng"],
                        ["frequency", "Tần suất"],
                        ["usage", "Cách dùng"],
                      ] as const
                    ).map(([key, label]) => (
                      <div
                        key={key}
                        className={
                          key === "medicine" || key === "usage"
                            ? "min-w-0 sm:col-span-2"
                            : "min-w-0"
                        }
                      >
                        <AdminFormField
                          id={`amend-rx-${index}-${key}`}
                          label={`${label} ${index + 1}`}
                        >
                          <Input
                            id={`amend-rx-${index}-${key}`}
                            maxLength={PRESCRIPTION_MAX_LENGTHS[key]}
                            value={line[key]}
                            onChange={(e) =>
                              setPrescription((rows) =>
                                rows.map((row, i) =>
                                  i === index
                                    ? { ...row, [key]: e.target.value }
                                    : row,
                                ),
                              )
                            }
                          />
                        </AdminFormField>
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      className="justify-self-start sm:col-span-2"
                      disabled={prescription.length === 1}
                      onClick={() =>
                        setPrescription((rows) =>
                          rows.filter((_, i) => i !== index),
                        )
                      }
                    >
                      Xóa thuốc {index + 1}
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setPrescription((rows) => [
                      ...rows,
                      { medicine: "", dose: "", frequency: "", usage: "" },
                    ])
                  }
                >
                  Thêm thuốc
                </Button>
                <FieldError message={prescriptionError} />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Không có đơn thuốc đã phát hành để sửa.
              </p>
            )}
          </FormSection>
        </fieldset>
      </div>
      <div className="shrink-0 border-t border-primary/20 bg-primary/5 px-3 py-3 sm:px-5">
        <AdminFormField
          id="amend-reason"
          label="Lý do sửa (bắt buộc)"
          error={errors.reason}
        >
          <Input
            id="amend-reason"
            className="h-10"
            disabled={pending}
            maxLength={2000}
            aria-required="true"
            value={reason}
            aria-invalid={!!errors.reason}
            aria-describedby={errors.reason ? "amend-reason-error" : undefined}
            onChange={(e) => setReason(e.target.value)}
          />
        </AdminFormField>
      </div>
      <AmendFooter onClose={onClose} pending={pending} />
    </form>
  );
}
