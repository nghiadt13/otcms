import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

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
  if (totalPages <= 1) return null;
  return (
    <nav
      aria-label={`Phân trang ${label}`}
      className="flex items-center justify-between gap-3"
    >
      <Button
        disabled={loading || page <= 0}
        onClick={() => onPageChange(page - 1)}
        variant="outline"
      >
        <ChevronLeft data-icon="inline-start" />
        Trang trước
      </Button>
      <p className="text-sm text-muted-foreground tabular-nums">
        Trang {page + 1}/{totalPages}
      </p>
      <Button
        disabled={loading || page >= totalPages - 1}
        onClick={() => onPageChange(page + 1)}
        variant="outline"
      >
        Trang sau
        <ChevronRight data-icon="inline-end" />
      </Button>
    </nav>
  );
}
