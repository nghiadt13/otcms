"use client";

import { PortalEmptyState } from "@/components/patient/PortalEmptyState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePatientAppointmentList } from "../../hooks/usePatientAppointmentList";
import type { AppointmentWhen } from "../../types/patientAppointment";
import { PatientAppointmentRow } from "./PatientAppointmentRow";
import { PatientLoadError } from "./PatientLoadError";

// Các trạng thái của danh sách: đang tải, lỗi, trống, có thẻ và điều hướng trang khi còn dữ liệu.

const EMPTY_TEXT: Record<AppointmentWhen, string> = {
  upcoming:
    "Bạn chưa có lịch hẹn sắp tới. Bấm Đặt lịch khám ở trên để chọn giờ phù hợp.",
  past: "Chưa có lịch hẹn nào đã qua.",
};

export function PatientAppointmentListSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4" role="status">
      <span className="sr-only">Đang tải lịch hẹn</span>
      {[0, 1].map((card) => (
        <div className="space-y-4 rounded-xl border bg-card p-6" key={card}>
          <Skeleton className="h-5 w-24" />
          <div className="flex gap-4">
            <Skeleton className="h-20 w-16" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-6 w-20" />
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
          <Skeleton className="h-12 w-full" />
        </div>
      ))}
    </div>
  );
}

export function PatientAppointmentListBody({
  when,
  patientId,
}: {
  when: AppointmentWhen;
  patientId?: string;
}) {
  const list = usePatientAppointmentList(when, patientId);

  if (list.loading) return <PatientAppointmentListSkeleton />;
  if (list.error)
    return (
      <PatientLoadError
        message={`Không tải được lịch hẹn. ${list.error}`}
        onRetry={list.reload}
      />
    );
  if (list.items.length === 0)
    return <PortalEmptyState>{EMPTY_TEXT[when]}</PortalEmptyState>;

  return (
    <div className="space-y-4">
      <ul className="space-y-4">
        {list.items.map((appointment) => (
          <PatientAppointmentRow
            appointment={appointment}
            key={appointment.id}
          />
        ))}
      </ul>
      {list.totalPages > 1 ? (
        <nav
          aria-label={`Phân trang lịch hẹn ${when === "past" ? "đã qua" : "sắp tới"}`}
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-sm text-muted-foreground tabular-nums">
            Trang {list.page + 1}/{list.totalPages}
          </p>
          <div className="flex gap-2">
            <Button
              disabled={list.loading || list.page <= 0}
              onClick={() => list.setPage(list.page - 1)}
              variant="outline"
            >
              <ChevronLeft data-icon="inline-start" />
              Trang trước
            </Button>
            <Button
              disabled={list.loading || list.page >= list.totalPages - 1}
              onClick={() => list.setPage(list.page + 1)}
              variant="outline"
            >
              Trang sau
              <ChevronRight data-icon="inline-end" />
            </Button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}
