import { PortalPagination } from "@/components/patient/PortalPagination";

export function PatientReviewPagination({
  label,
  page,
  totalPages,
  loading,
  onPageChange,
}: {
  label: string;
  page: number;
  totalPages: number;
  loading: boolean;
  onPageChange: (page: number) => void;
}) {
  return (
    <PortalPagination
      label={`Phân trang ${label}`}
      loading={loading}
      onPageChange={onPageChange}
      page={page}
      totalPages={totalPages}
    />
  );
}
