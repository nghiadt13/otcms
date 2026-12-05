import { Suspense } from "react";
import { ResultListScreen } from "@/features/medical-records/components/ResultListScreen";

export const metadata = {
  title: "Lịch sử khám bệnh | OTCMS",
};

export default function PatientVisitHistoryPage() {
  return (
    <Suspense fallback={null}>
      <ResultListScreen historyOnly />
    </Suspense>
  );
}
