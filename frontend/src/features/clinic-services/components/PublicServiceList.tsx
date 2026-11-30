import { ChevronRight, Clock } from "lucide-react";
import Link from "next/link";
import { formatClinicServicePrice } from "../formatClinicServicePrice";
import type { PublicService } from "../types/clinicService";

// Danh sách dịch vụ công khai: một khung có vạch chia, cả dòng là liên kết tới chi tiết.
// `filtered` cho biết có tiêu chí lọc đang áp dụng, để câu trống gợi ý bỏ lọc.
export function PublicServiceList({
  services,
  filtered,
}: {
  services: PublicService[];
  filtered: boolean;
}) {
  if (services.length === 0) {
    return (
      <div className="mt-4 max-w-2xl rounded-lg border bg-card p-5 sm:p-6">
        <p className="text-lg font-semibold">Chưa có dịch vụ phù hợp.</p>
        <p className="mt-2 text-base leading-7 text-muted-foreground">
          {filtered
            ? "Thử đổi từ khóa, chọn mức giá khác hoặc xóa bộ lọc."
            : "Hiện chưa có dịch vụ nào trong danh mục."}
        </p>
      </div>
    );
  }

  return (
    <ul className="mt-4 divide-y divide-border overflow-hidden rounded-lg border bg-card">
      {services.map((service) => (
        <li key={service.id}>
          <Link
            aria-label={`Xem chi tiết ${service.name}`}
            className="grid gap-3 px-4 py-4 outline-none hover:bg-secondary/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,12rem)] md:items-center md:gap-6"
            href={`/services/${encodeURIComponent(service.id)}`}
          >
            <div className="min-w-0">
              <h2 className="text-lg leading-snug font-semibold wrap-anywhere md:text-xl">
                {service.name}
              </h2>
              {service.description?.trim() ? (
                <p className="mt-1 line-clamp-2 text-sm leading-6 wrap-anywhere text-muted-foreground md:text-base">
                  {service.description}
                </p>
              ) : null}
              {Number.isInteger(service.durationMinutes) &&
              service.durationMinutes > 0 ? (
                <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock aria-hidden className="size-4 shrink-0" />
                  {service.durationMinutes} phút
                </p>
              ) : null}
            </div>
            <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 md:flex md:flex-col md:items-end">
              <span className="order-last min-w-0 text-right text-base font-semibold wrap-anywhere text-primary tabular-nums md:order-first md:text-lg">
                {formatClinicServicePrice(service.price)}
              </span>
              <span className="inline-flex items-center gap-1 text-sm font-medium text-primary">
                Xem chi tiết
                <ChevronRight aria-hidden className="size-4 shrink-0" />
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
