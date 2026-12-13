import { publicApiRequest } from "@/lib/api/client";

export type CounterServiceType =
  | "BOOKING"
  | "APPOINTMENT_PAYMENT"
  | "CLINICAL_ORDER_PAYMENT";

export const COUNTER_SERVICE_TYPE_LABELS: Record<CounterServiceType, string> = {
  BOOKING: "Đặt lịch khám",
  APPOINTMENT_PAYMENT: "Thanh toán lịch hẹn",
  CLINICAL_ORDER_PAYMENT: "Thanh toán chỉ định",
};

export type PublicWalkInTicket = {
  entryId: string;
  clinicDate: string;
  queueNumber: number;
  displayName: string | null;
  phone: string | null;
  serviceType: CounterServiceType | null;
  status: "WAITING" | "CALLED" | "ABSENT" | "LEFT_RECEPTION";
  ticketToken: string;
  aheadCount: number;
  arrivedAt: string;
  calledAt: string | null;
};

export function issuePublicWalkInTicket(input: {
  proof: string;
  displayName: string;
  phone: string;
  serviceType?: CounterServiceType;
}) {
  return publicApiRequest<PublicWalkInTicket>(
    "/api/v1/public/counter-queue/walk-in",
    {
      method: "POST",
      body: JSON.stringify({
        proof: input.proof,
        displayName: input.displayName.trim(),
        phone: input.phone.trim(),
        serviceType: input.serviceType ?? null,
      }),
    },
  );
}

export function getPublicWalkInTicketStatus(
  ticketToken: string,
  signal?: AbortSignal,
) {
  return publicApiRequest<PublicWalkInTicket>(
    `/api/v1/public/counter-queue/tickets/${encodeURIComponent(ticketToken)}`,
    { signal },
  );
}
