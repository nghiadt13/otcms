import type { Metadata } from "next";
import { ClosingScreen } from "@/features/doctor-exam/components/ClosingScreen";
import { ExaminationScreen } from "@/features/doctor-exam/components/ExaminationScreen";
import { ParaclinicalScreen } from "@/features/doctor-exam/components/ParaclinicalScreen";
import { TreatmentScreen } from "@/features/doctor-exam/components/TreatmentScreen";

import { VisitWorkflowScroll } from "@/features/doctor-exam/components/VisitWorkflowScroll";

export const metadata: Metadata = { title: "Khám bệnh" };

export default function DoctorExaminationPage() {
  return (
    <div className="space-y-6">
      <VisitWorkflowScroll />
      <ExaminationScreen />
      <TreatmentScreen />
      <ParaclinicalScreen />
      <ClosingScreen />
    </div>
  );
}
