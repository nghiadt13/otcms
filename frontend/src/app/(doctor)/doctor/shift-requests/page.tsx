import type { Metadata } from "next";
import { ShiftUnavailabilityRequests } from "@/features/staff-shifts/components/ShiftUnavailabilityRequests";

const title = "Báo nghỉ";

export const metadata: Metadata = { title: `${title} | OTCMS` };

export default function DoctorShiftRequestsPage() {
  return <ShiftUnavailabilityRequests title={title} variant="doctor" />;
}
