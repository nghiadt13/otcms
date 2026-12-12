"use client";

import { PageHeader } from "@/components/PageHeader";
import { DoctorLoadState } from "./DoctorLoadState";
import { useAdvice, useExamination } from "../hooks/useDoctorData";
import { directionsLockedByAdvice } from "../schema/adviceDirectionRules";
import { ExaminationForm } from "./ExaminationForm";
import { ParaclinicalResultsSummary } from "./ParaclinicalResultsSummary";
import { isVisitClosed } from "./doctorStatus";
import { useVisitWorkspace } from "./VisitWorkspaceProvider";

export function ExaminationScreen({
  embedded = false,
}: { embedded?: boolean } = {}) {
  const { visitId, context, notifyExaminationChanged } = useVisitWorkspace();
  const { data, error, loading, refresh } = useExamination(visitId);
  const advice = useAdvice(visitId);

  return (
    <>
      {embedded ? (
        <div className="mb-4">
          <h2 className="text-lg font-semibold tracking-tight">
            1. Khám lâm sàng & Chẩn đoán
          </h2>
          <p className="text-xs text-muted-foreground">
            Ghi nhận lý do khám, phát hiện lâm sàng, hướng điều trị và chẩn đoán
            ICD-10.
          </p>
        </div>
      ) : (
        <PageHeader
          title="Khám bệnh"
          description="Ghi nhận lý do khám, khám lâm sàng và chẩn đoán ICD-10; xem kèm kết quả cận lâm sàng đã có."
        />
      )}
      {loading || error || !data ? (
        <DoctorLoadState loading={loading} error={error} retry={refresh} />
      ) : (
        <ExaminationForm
          key={`${data.status}-${data.version}`}
          visitId={visitId}
          initial={data}
          locked={isVisitClosed(context?.status ?? null)}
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
        />
      )}
    </>
  );
}
