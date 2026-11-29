import { StatusBadge } from "@/components/admin/StatusBadge";
import {
  CLINICAL_ORDER_PAYMENT_LABELS,
  CLINICAL_ORDER_PAYMENT_TONE,
  CLINICAL_ORDER_STATUS_LABELS,
  CLINICAL_ORDER_STATUS_TONE,
} from "@/lib/domain/clinicVisit";
import type { TodayPatient } from "../types/doctorExam";

// Ô tên bệnh nhân và ô chỉ định trong bảng "Bệnh nhân hôm nay" (tách khỏi TodayPatientTable cho gọn).

export function PatientCell({
  patient,
  isCalling,
}: {
  patient: TodayPatient;
  isCalling: boolean;
}) {
  const facts = [
    patient.age !== null ? `${patient.age} tuổi` : null,
    patient.sex,
    patient.source === "WALK_IN" ? "Vãng lai" : "Đặt hẹn",
  ].filter(Boolean);
  return (
    <div className="min-w-0">
      <p className="break-words font-medium">
        {patient.patientName}
        {isCalling ? (
          <StatusBadge tone="info" className="ml-2 align-middle">
            Đang gọi
          </StatusBadge>
        ) : null}
      </p>
      {facts.length ? (
        <p className="break-words text-xs text-muted-foreground">
          {facts.join(" · ")}
        </p>
      ) : null}
    </div>
  );
}

export function ServiceCell({ patient }: { patient: TodayPatient }) {
  const orders = patient.serviceOrders ?? [];
  return (
    <div className="min-w-0 space-y-1">
      <p className="break-words">{patient.serviceName}</p>
      {orders.length ? (
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {orders.length} chỉ định cận lâm sàng
          </summary>
          <ul className="space-y-2 border-t pt-2">
            {orders.map((order) => (
              <li key={order.id} className="space-y-1">
                <p className="break-words text-sm font-medium">
                  {order.serviceName}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <StatusBadge tone={CLINICAL_ORDER_STATUS_TONE[order.status]}>
                    {CLINICAL_ORDER_STATUS_LABELS[order.status]}
                  </StatusBadge>
                  <StatusBadge
                    tone={CLINICAL_ORDER_PAYMENT_TONE[order.paymentStatus]}
                  >
                    {CLINICAL_ORDER_PAYMENT_LABELS[order.paymentStatus]}
                  </StatusBadge>
                </div>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
