import { LaboratoryPreview } from "@/features/laboratory/components/LaboratoryPreview";
import { ShiftUnavailabilityRequests } from "@/features/staff-shifts/components/ShiftUnavailabilityRequests";

export const metadata = { title: "Báo nghỉ / báo bận | OTCMS" };

export default function LaboratoryShiftRequestsPage() {
  return (
    <LaboratoryPreview
      initialScreen="Báo nghỉ / báo bận"
      headerTitle="Báo nghỉ / báo bận"
    >
      <ShiftUnavailabilityRequests />
    </LaboratoryPreview>
  );
}
