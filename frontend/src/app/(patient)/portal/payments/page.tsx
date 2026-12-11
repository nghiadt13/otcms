import { redirect } from "next/navigation";
import { PATIENT_ROUTES } from "@/lib/routes/patientRoutes";

// Mục "Thanh toán" mở thẳng lịch sử thanh toán, không qua danh sách hóa đơn.
export default function PaymentsPage() {
  redirect(PATIENT_ROUTES.paymentHistory);
}
