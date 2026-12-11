import type { Metadata } from "next";
import { DoctorClinicalCockpit } from "@/features/doctor-exam/components/DoctorClinicalCockpit";

export const metadata: Metadata = { title: "Khám bệnh" };

export default function DoctorExaminationPage() {
  return <DoctorClinicalCockpit />;
}
