import type { Metadata } from "next";
import { RefundsManagement } from "@/features/billing/components/RefundsManagement";

export const metadata: Metadata = { title: "Chờ hoàn tiền" };

// Lễ tân gửi yêu cầu hoàn tiền để admin duyệt (UC56 AF2, BR-53): dùng chung màn với Admin. Layout của
// khu lễ tân (ReceptionAuthGate) đã chặn mọi tài khoản không phải lễ tân.
export default function ReceptionRefundsPage() {
  return <RefundsManagement role="reception" />;
}
