import { AdminShiftUnavailabilityReview } from "@/features/staff-shifts/components/AdminShiftUnavailabilityReview";
import { ADMIN_ROUTES } from "@/lib/routes/adminRoutes";

export const metadata = { title: "Yêu cầu báo nghỉ | OTCMS Admin" };

export default function AdminShiftUnavailabilityRequestsPage() {
  return (
    <AdminShiftUnavailabilityReview shiftsHref={ADMIN_ROUTES.staffShifts} />
  );
}
