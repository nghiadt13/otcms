import type { Metadata } from "next";
import { DoctorVisitHistoryScreen } from "@/features/doctor-exam/components/DoctorVisitHistoryScreen";

export const metadata: Metadata = { title: "Lịch sử khám bệnh" };

export default function DoctorVisitHistoryPage() {
  return <DoctorVisitHistoryScreen />;
}
