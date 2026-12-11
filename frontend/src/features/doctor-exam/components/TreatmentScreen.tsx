"use client";

import { useEffect, useState } from "react";
import { formatDate } from "@/lib/format/formatDate";
import { DoctorLoadState } from "./DoctorLoadState";
import {
  useAdvice,
  useDoctorExamApi,
  useExamination,
  usePrescription,
} from "../hooks/useDoctorData";
import { AdviceForm, type AdviceSummary } from "./AdviceForm";
import { PrescriptionForm, type PrescriptionSummary } from "./PrescriptionForm";
import { isVisitClosed } from "./doctorStatus";
import { useVisitWorkspace } from "./VisitWorkspaceProvider";
import { VisitWorkflowSection } from "./VisitWorkflowSection";

// Tab Điều trị: lời dặn & mốc tái khám dự kiến (UC42), đơn thuốc (UC43).

export function TreatmentScreen() {
  const { visitId, context, examinationRevision } = useVisitWorkspace();
  const examination = useExamination(visitId);
  const advice = useAdvice(visitId);
  const prescription = usePrescription(visitId);
  const api = useDoctorExamApi();
  const closed = isVisitClosed(context?.status ?? null);
  const loading =
    examination.data === undefined ||
    advice.data === undefined ||
    prescription.data === undefined;
  const error = examination.error ?? advice.error ?? prescription.error;
  const noExamination = examination.data?.status === null;

  const [adviceSummary, setAdviceSummary] = useState<AdviceSummary>();
  const [prescriptionSummary, setPrescriptionSummary] =
    useState<PrescriptionSummary>();
  const medicineCount = prescriptionSummary?.count ?? 0;
  const followUpDate = adviceSummary?.date;
  const summary = [];
  if (medicineCount || adviceSummary?.hasAdvice)
    summary.push(`${medicineCount} thuốc trong đơn`);
  if (followUpDate) summary.push(`Tái khám: ${formatDate(followUpDate)}`);

  useEffect(() => {
    if (examinationRevision > 0) {
      examination.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examinationRevision]);

  return (
    <VisitWorkflowSection
      id="treatment"
      title="Điều trị và đơn thuốc"
      description="Lời dặn sau khám, mốc ngày tái khám dự kiến và kê đơn điện tử cho bệnh nhân."
      summary={summary}
      unsaved={adviceSummary?.unsaved || prescriptionSummary?.unsaved}
    >
      {loading || error ? (
        <DoctorLoadState
          loading={loading && !error}
          error={error}
          retry={() => {
            examination.refresh();
            advice.refresh();
            prescription.refresh();
          }}
        />
      ) : (
        <div className="space-y-6">
          <AdviceForm
            key={`advice-${advice.data?.version ?? "new"}`}
            visitId={visitId}
            initial={advice.data ?? null}
            disabled={closed || noExamination || advice.loading}
            disabledReason={
              noExamination
                ? "Cần lưu ghi nhận khám (tab Khám bệnh) trước khi ghi lời dặn."
                : undefined
            }
            treatmentDirections={
              noExamination
                ? null
                : (examination.data?.treatmentDirections ?? null)
            }
            onSaved={advice.refresh}
            onSummaryChange={setAdviceSummary}
          />
          <PrescriptionForm
            key={`rx-${visitId}-${prescription.data?.version ?? "new"}`}
            visitId={visitId}
            initial={prescription.data ?? null}
            available={api.capabilities.prescriptions}
            locked={closed || prescription.loading}
            onSaved={prescription.refresh}
            onSummaryChange={setPrescriptionSummary}
          />
        </div>
      )}
    </VisitWorkflowSection>
  );
}
