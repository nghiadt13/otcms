"use client";

import { useState } from "react";
import { DoctorLoadState } from "./DoctorLoadState";
import { useAdvice, useExamination } from "../hooks/useDoctorData";
import { directionsLockedByAdvice } from "../schema/adviceDirectionRules";
import { ExaminationForm, type ExaminationSummary } from "./ExaminationForm";
import { ParaclinicalResultsSummary } from "./ParaclinicalResultsSummary";
import { isVisitClosed } from "./doctorStatus";
import { useVisitWorkspace } from "./VisitWorkspaceProvider";
import { VisitWorkflowSection } from "./VisitWorkflowSection";

export function ExaminationScreen({
  embedded = false,
}: { embedded?: boolean } = {}) {
  const { visitId, context, notifyExaminationChanged } = useVisitWorkspace();
  const { data, error, loading, refresh } = useExamination(visitId);
  const advice = useAdvice(visitId);
  const [summary, setSummary] = useState<ExaminationSummary>();
  const reason = summary?.reason;
  const diagnosis = summary?.diagnosis;

  return (
    <VisitWorkflowSection
      id="examination"
      title="Khám bệnh"
      description="Ghi nhận lý do khám, khám lâm sàng và chẩn đoán ICD-10; xem kèm kết quả cận lâm sàng đã có."
      summary={
        reason || diagnosis
          ? [
              reason ? `Lý do khám: ${reason}` : "Chưa có lý do khám",
              diagnosis
                ? `Chẩn đoán chính: ${diagnosis}`
                : "Chưa có chẩn đoán chính",
            ]
          : undefined
      }
      unsaved={summary?.unsaved}
    >
      {error || !data ? (
        <DoctorLoadState loading={loading} error={error} retry={refresh} />
      ) : (
        <ExaminationForm
          key={`${data.status}-${data.version}`}
          visitId={visitId}
          initial={data}
          locked={isVisitClosed(context?.status ?? null)}
          refreshing={loading}
          aside={
            embedded ? undefined : (
              <ParaclinicalResultsSummary visitId={visitId} />
            )
          }
          lockedDirections={directionsLockedByAdvice(advice.data)}
          onSaved={() => {
            refresh();
            notifyExaminationChanged();
          }}
          onSummaryChange={setSummary}
        />
      )}
    </VisitWorkflowSection>
  );
}
