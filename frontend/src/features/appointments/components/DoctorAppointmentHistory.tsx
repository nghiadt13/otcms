"use client";

import {
  CalendarDays,
  ChevronRight,
  ClipboardList,
  RotateCcw,
  SlidersHorizontal,
  Stethoscope,
} from "lucide-react";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge, type StatusTone } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/api/client";
import {
  addDays,
  formatDate,
  formatTime,
  todayIsoDate,
} from "@/lib/format/formatDate";
import { messageFromError } from "@/lib/messages/appMessages";
import { DoctorAppointmentDetailSheet } from "./DoctorAppointmentDetailSheet";

type Appointment = {
  id: string;
  patientName: string | null;
  patientCode?: string | null;
  serviceName: string | null;
  doctorDisplayName: string | null;
  startTime: string;
  status: string;
};
type AppointmentPage = {
  items: Appointment[];
  totalElements: number;
  totalPages: number;
};

const STATUS_OPTIONS = [
  ["CONFIRMED", "Đã đặt"],
  ["CHECKED_IN", "Đã tiếp nhận"],
  ["IN_PROGRESS", "Đang khám"],
  ["COMPLETED", "Đã hoàn thành"],
  ["CANCELLED", "Đã hủy"],
  ["NO_SHOW", "Không đến"],
] as const;

const STATUS_VIEW: Record<string, { label: string; tone: StatusTone }> = {
  CONFIRMED: { label: "Đã đặt", tone: "info" },
  BOOKED: { label: "Đã đặt", tone: "info" },
  CHECKED_IN: { label: "Đã tiếp nhận", tone: "success" },
  IN_PROGRESS: { label: "Đang khám", tone: "success" },
  COMPLETED: { label: "Đã hoàn thành", tone: "success" },
  CANCELLED: { label: "Đã hủy", tone: "neutral" },
  NO_SHOW: { label: "Không đến", tone: "warning" },
};

function doctorName(value: string | null): string {
  if (!value) return "Chưa phân công bác sĩ";
  return /^BS\.?\s*/i.test(value) ? value : `BS. ${value}`;
}

export function DoctorAppointmentHistory() {
  const today = todayIsoDate();
  const [from, setFrom] = useState(addDays(today, -30));
  const [to, setTo] = useState(today);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [loadedPage, setLoadedPage] = useState<{
    key: string;
    result: AppointmentPage | null;
    error: string;
  } | null>(null);
  const [reload, setReload] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const invalidRange = !from || !to || from > to || to >= addDays(from, 90);
  const requestKey = `${from}|${to}|${status}|${page}|${size}|${reload}`;
  const currentPage = loadedPage?.key === requestKey ? loadedPage : null;
  const result = currentPage?.result ?? null;
  const error = currentPage?.error ?? "";
  const loading = !invalidRange && currentPage === null;
  const totalPages = Math.max(1, result?.totalPages ?? 1);
  const firstResult = result?.totalElements ? page * size + 1 : 0;
  const lastResult = result
    ? Math.min((page + 1) * size, result.totalElements)
    : 0;

  useEffect(() => {
    if (invalidRange) return;

    const controller = new AbortController();
    const key = `${from}|${to}|${status}|${page}|${size}|${reload}`;
    const params = new URLSearchParams({
      from,
      to,
      page: String(page),
      size: String(size),
    });
    if (status) params.set("status", status);
    apiRequest<AppointmentPage>(`/api/v1/appointments?${params}`, {
      signal: controller.signal,
    })
      .then((data) => setLoadedPage({ key, result: data, error: "" }))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setLoadedPage({
            key,
            result: null,
            error: messageFromError(cause),
          });
      });

    return () => controller.abort();
  }, [from, to, status, page, size, reload, invalidRange]);

  function clearFilters() {
    setFrom(addDays(today, -30));
    setTo(today);
    setStatus("");
    setPage(0);
    setSize(20);
    setReload((value) => value + 1);
  }

  return (
    <div className="@container space-y-4">
      <PageHeader
        title="Lịch sử lịch hẹn"
        description="Tra cứu lịch đã đặt, xem trạng thái và mở thông tin chi tiết từng lịch."
      />

      <section
        aria-labelledby="doctor-appointment-filters"
        className="space-y-4 rounded-xl border bg-card p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="doctor-appointment-filters"
            className="flex items-center gap-2 text-base font-semibold"
          >
            <SlidersHorizontal aria-hidden className="size-4 text-primary" />
            Bộ lọc
          </h2>
          <Button
            type="button"
            variant="ghost"
            className="h-10 text-primary"
            onClick={clearFilters}
          >
            <RotateCcw aria-hidden />
            Đặt lại bộ lọc
          </Button>
        </div>

        <div className="grid gap-3 @min-[20rem]:grid-cols-2 @3xl:grid-cols-4">
          <label className="grid min-w-0 grid-cols-1 gap-2 text-sm font-medium">
            <span>Từ ngày</span>
            <Input
              className="h-10"
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(0);
              }}
            />
          </label>
          <label className="grid min-w-0 grid-cols-1 gap-2 text-sm font-medium">
            <span>Đến ngày</span>
            <Input
              className="h-10"
              type="date"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(0);
              }}
            />
          </label>
          <label className="grid min-w-0 gap-2 text-sm font-medium @min-[20rem]:col-span-2 @md:col-span-1">
            <span>Trạng thái lịch hẹn</span>
            <NativeSelect
              aria-label="Lọc theo trạng thái lịch hẹn"
              className="w-full [&>select]:h-10"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(0);
              }}
            >
              <NativeSelectOption value="">
                Tất cả trạng thái
              </NativeSelectOption>
              {STATUS_OPTIONS.map(([value, label]) => (
                <NativeSelectOption key={value} value={value}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
          <label className="grid min-w-0 gap-2 text-sm font-medium @min-[20rem]:col-span-2 @md:col-span-1">
            <span>Số lịch mỗi trang</span>
            <NativeSelect
              aria-label="Số lịch hẹn mỗi trang"
              className="w-full [&>select]:h-10"
              value={String(size)}
              onChange={(event) => {
                setSize(Number(event.target.value));
                setPage(0);
              }}
            >
              {[10, 20, 50].map((count) => (
                <NativeSelectOption key={count} value={String(count)}>
                  {count} lịch
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        </div>
      </section>

      {result ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
          <p aria-live="polite" className="text-muted-foreground">
            <strong className="font-semibold text-foreground">
              {result.totalElements ? `${firstResult}–${lastResult} / ` : ""}
              {result.totalElements}
            </strong>{" "}
            lịch hẹn
          </p>
          <p className="flex items-center gap-2 text-muted-foreground">
            <CalendarDays aria-hidden className="size-4 text-primary" />
            {formatDate(from)} đến {formatDate(to)}
          </p>
        </div>
      ) : null}

      {invalidRange ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          Khoảng ngày không hợp lệ. Hãy chọn ngày bắt đầu trước ngày kết thúc và
          giới hạn trong 90 ngày.
        </p>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-card p-4"
        >
          <p className="text-sm text-destructive">{error}</p>
          <Button
            variant="outline"
            onClick={() => setReload((value) => value + 1)}
          >
            Thử tải lại
          </Button>
        </div>
      ) : loading ? (
        <ul
          aria-label="Đang tải lịch hẹn"
          aria-busy="true"
          className="space-y-3"
        >
          {[0, 1, 2].map((item) => (
            <li
              key={item}
              className="grid gap-3 rounded-xl border bg-card p-3 @2xl:grid-cols-[minmax(0,1fr)_auto] @2xl:items-center"
            >
              <div className="flex items-start gap-3">
                <Skeleton className="h-20 w-20 shrink-0" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-5 w-40 max-w-full" />
                  <Skeleton className="h-4 w-52 max-w-full" />
                  <Skeleton className="h-4 w-32 max-w-full" />
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 border-t pt-3 @2xl:border-0 @2xl:pt-0">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-10 w-28" />
              </div>
            </li>
          ))}
        </ul>
      ) : !result || result.totalElements === 0 ? (
        <div className="rounded-lg border bg-card px-4 py-8 text-center">
          <h2 className="font-semibold">Không tìm thấy lịch hẹn</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {status
              ? "Thử chọn trạng thái khác hoặc mở rộng khoảng ngày."
              : "Thử mở rộng khoảng ngày để xem các lịch hẹn cũ hơn."}
          </p>
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {result.items.map((appointment) => {
              const appointmentStatus = STATUS_VIEW[appointment.status] ?? {
                label: "Chưa xác định",
                tone: "neutral" as const,
              };
              const date = formatDate(appointment.startTime);
              const [day, month, year] = date.split("/");
              const time = formatTime(appointment.startTime);
              return (
                <li key={appointment.id}>
                  <article className="grid gap-3 rounded-xl border bg-card p-3 @2xl:grid-cols-[minmax(0,1fr)_auto] @2xl:items-center @2xl:gap-4 @2xl:px-4">
                    <div className="flex min-w-0 items-start gap-3 @2xl:gap-4">
                      <time
                        className="flex w-20 shrink-0 flex-col items-center rounded-lg bg-primary/5 px-1 py-2 text-center tabular-nums"
                        dateTime={appointment.startTime}
                      >
                        <span className="sr-only">{`${date} ${time}`}</span>
                        <span
                          aria-hidden
                          className="text-2xl leading-none font-semibold text-primary"
                        >
                          {day}
                        </span>
                        {month && year ? (
                          <span
                            aria-hidden
                            className="mt-1 text-xs text-muted-foreground"
                          >
                            {month}/{year}
                          </span>
                        ) : null}
                        <span
                          aria-hidden
                          className="mt-1 border-t border-primary/15 px-1 pt-1 text-sm font-semibold text-primary"
                        >
                          {time}
                        </span>
                      </time>
                      <div className="min-w-0 space-y-1 wrap-anywhere">
                        <h2 className="text-base font-semibold">
                          {appointment.patientName ?? "Chưa có tên bệnh nhân"}
                        </h2>
                        {appointment.patientCode ? (
                          <p className="text-xs text-muted-foreground">
                            Mã bệnh nhân: {appointment.patientCode}
                          </p>
                        ) : null}
                        <p className="flex items-start gap-2 text-sm">
                          <ClipboardList
                            aria-hidden
                            className="mt-0.5 size-4 shrink-0 text-primary"
                          />
                          <span>
                            {appointment.serviceName ?? "Chưa xác định dịch vụ"}
                          </span>
                        </p>
                        <p className="flex items-start gap-2 text-sm text-muted-foreground">
                          <Stethoscope
                            aria-hidden
                            className="mt-0.5 size-4 shrink-0 text-primary"
                          />
                          <span>
                            {doctorName(appointment.doctorDisplayName)}
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 @2xl:justify-end @2xl:gap-3 @2xl:border-0 @2xl:pt-0">
                      <StatusBadge tone={appointmentStatus.tone}>
                        {appointmentStatus.label}
                      </StatusBadge>
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10 text-primary"
                        onClick={() => setSelectedId(appointment.id)}
                      >
                        Xem chi tiết
                        <ChevronRight aria-hidden />
                      </Button>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
          <nav
            aria-label="Phân trang lịch hẹn"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3"
          >
            <p className="text-sm text-muted-foreground">
              Trang {page + 1} / {totalPages}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={page === 0 || loading}
                onClick={() => setPage((value) => Math.max(0, value - 1))}
              >
                Trước
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={page + 1 >= totalPages || loading}
                onClick={() =>
                  setPage((value) => Math.min(totalPages - 1, value + 1))
                }
              >
                Tiếp
              </Button>
            </div>
          </nav>
        </>
      )}

      <DoctorAppointmentDetailSheet
        appointmentId={selectedId}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}
