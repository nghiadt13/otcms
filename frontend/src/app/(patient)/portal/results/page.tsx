import { redirect } from "next/navigation";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";

// Danh sách "Kết quả khám" đã gộp vào Lịch sử khám bệnh; trang chi tiết /portal/results/{id} vẫn giữ.
export default function PatientResultsPage() {
  redirect(PATIENT_ROUTES.visitHistory);
}
