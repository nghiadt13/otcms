import type { Metadata } from "next";
import { ClosingScreen } from "@/features/doctor-exam/components/ClosingScreen";
import { ExaminationScreen } from "@/features/doctor-exam/components/ExaminationScreen";
import { ParaclinicalScreen } from "@/features/doctor-exam/components/ParaclinicalScreen";
import { TreatmentScreen } from "@/features/doctor-exam/components/TreatmentScreen";

import { VisitWorkflowScroll } from "@/features/doctor-exam/components/VisitWorkflowScroll";

export const metadata: Metadata = { title: "Khám bệnh" };

export default function DoctorExaminationPage() {
  return (
    <div className="space-y-10">
      <VisitWorkflowScroll />
      <section aria-label="Khám lâm sàng">
        <ExaminationScreen />
      </section>
      <section
        id="treatment"
        aria-label="Điều trị và đơn thuốc"
        className="scroll-mt-24 border-t pt-8"
      >
        <TreatmentScreen />
      </section>
      <section
        id="paraclinical"
        aria-label="Cận lâm sàng"
        className="scroll-mt-24 border-t pt-8"
      >
        <ParaclinicalScreen />
      </section>
      <section
        id="closing"
        aria-label="Hoàn tất lượt khám"
        className="scroll-mt-24 border-t pt-8"
      >
        <ClosingScreen />
      </section>
    </div>
  );
}
