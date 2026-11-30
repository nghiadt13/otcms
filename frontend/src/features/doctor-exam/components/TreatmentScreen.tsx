"use client";

import { PageHeader } from "@/components/PageHeader";
import { DoctorLoadState } from "./DoctorLoadState";
import {
  useAdvice,
  useDoctorExamApi,
  useExamination,
  usePrescription,
} from "../hooks/useDoctorData";
import { AdviceForm } from "./AdviceForm";
import { PrescriptionForm } from "./PrescriptionForm";
import { isVisitClosed } from "./doctorStatus";
import { useVisitWorkspace } from "./VisitWorkspaceProvider";

// Tab Điều trị: lời dặn & mốc tái khám dự kiến (UC42), đơn thuốc (UC43).

export function TreatmentScreen() {
  const { visitId, context } = useVisitWorkspace();
  const examination = useExamination(visitId);
  const advice = useAdvice(visitId);
  const prescription = usePrescription(visitId);
  const api = useDoctorExamApi();
  const closed = isVisitClosed(context?.status ?? null);
  const loading = examination.loading || advice.loading || prescription.loading;
  const error = examination.error ?? advice.error ?? prescription.error;
  const noExamination = examination.data?.status === null;

  return (
    <>
      <PageHeader
        title="Điều trị và đơn thuốc"
        description="Lời dặn sau khám, mốc ngày tái khám dự kiến và kê đơn điện tử cho bệnh nhân."
      />
      {loading || error ? (
        <DoctorLoadState
          loading={loading}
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
            disabled={closed || noExamination}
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
          />
          <PrescriptionForm
            key={`rx-${visitId}-${prescription.data?.version ?? "new"}`}
            visitId={visitId}
            initial={prescription.data ?? null}
            available={api.capabilities.prescriptions}
            locked={closed}
            onSaved={prescription.refresh}
          />
        </div>
      )}
    </>
  );
}
