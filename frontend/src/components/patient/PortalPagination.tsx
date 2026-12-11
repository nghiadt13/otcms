import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Phân trang dùng chung cho mọi danh sách khu bệnh nhân: "Trang x/y" bên trái, hai nút viền
 * bên phải. `page` đánh số từ 0. Danh sách biết tổng số trang thì truyền `totalPages`; danh sách chỉ
 * biết còn trang sau hay không (hóa đơn) thì truyền `hasMore`, khi đó chỉ ghi "Trang x".
 * Không render gì khi chỉ có một trang.
 */
export function PortalPagination({
  label,
  page,
  totalPages,
  hasMore = false,
  loading = false,
  onPageChange,
}: {
  /** Tên vùng cho trình đọc màn hình, ví dụ "Phân trang hóa đơn". */
  label: string;
  page: number;
  totalPages?: number;
  hasMore?: boolean;
  loading?: boolean;
  onPageChange: (page: number) => void;
}) {
  const hasNext = totalPages === undefined ? hasMore : page + 1 < totalPages;
  const single =
    totalPages === undefined ? page === 0 && !hasMore : totalPages <= 1;
  if (single) return null;

  return (
    <nav
      aria-label={label}
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <p className="text-sm text-muted-foreground tabular-nums">
        {totalPages === undefined
          ? `Trang ${page + 1}`
          : `Trang ${page + 1}/${totalPages}`}
      </p>
      <div className="flex gap-2">
        <Button
          disabled={loading || page <= 0}
          onClick={() => onPageChange(page - 1)}
          variant="outline"
        >
          <ChevronLeft data-icon="inline-start" />
          Trang trước
        </Button>
        <Button
          disabled={loading || !hasNext}
          onClick={() => onPageChange(page + 1)}
          variant="outline"
        >
          Trang sau
          <ChevronRight data-icon="inline-end" />
        </Button>
      </div>
    </nav>
  );
}
