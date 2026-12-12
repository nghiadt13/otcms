"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { StatusBadge, type StatusTone } from "@/components/admin/StatusBadge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiRequest } from "@/lib/api/client";
import {
  addDays,
  formatDate,
  formatTime,
  todayIsoDate,
} from "@/lib/format/formatDate";
import { messageFromError } from "@/lib/messages/appMessages";
import { cn } from "@/lib/utils";
import { DoctorAppointmentDetailSheet } from "./DoctorAppointmentDetailSheet";

type Shift = {
  id: string;
  startsAt: string;
  endsAt: string;
  roomId: string | null;
};

type ShiftAppointment = {
  id: string;
  patientName: string | null;
  patientCode?: string | null;
  serviceName: string | null;
  startTime: string;
  endTime: string;
  status: string;
};

type AppointmentPage = {
  items: ShiftAppointment[];
  totalPages: number;
};

type Period = "week" | "day";
type View = "grid" | "list";

const TIME_ZONE = "Asia/Ho_Chi_Minh";
const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const TOGGLE_ITEM_CLASS =
  "h-11 motion-reduce:transition-none aria-pressed:bg-primary/10 aria-pressed:text-primary";

function startOfWeek(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return addDays(date, weekday === 0 ? -6 : 1 - weekday);
}

function localDateKey(value: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const byType = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return `${byType.year}-${byType.month}-${byType.day}`;
}

function weekdayShort(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

function shiftTime(shift: Shift): string {
  return `${formatTime(shift.startsAt)}–${formatTime(shift.endsAt)}`;
}

function ShiftButton({
  shift,
  onSelect,
  className,
}: {
  shift: Shift;
  onSelect: (shift: Shift) => void;
  className?: string;
}) {
  const label = shiftTime(shift);
  return (
    <Button
      type="button"
      variant="outline"
      className={cn(
        "h-11 border-primary/20 bg-card px-1.5 font-semibold text-primary tabular-nums hover:border-primary/40 hover:bg-primary/10 hover:text-primary motion-reduce:transition-none",
        className,
      )}
      onClick={() => onSelect(shift)}
      aria-label={`Xem chi tiết ca ${label} ngày ${formatDate(shift.startsAt)}`}
    >
      {label}
    </Button>
  );
}

const APPOINTMENT_STATUS: Record<string, { label: string; tone: StatusTone }> =
  {
    CONFIRMED: { label: "Đã đặt", tone: "info" },
    CHECKED_IN: { label: "Đã tiếp nhận", tone: "success" },
    IN_PROGRESS: { label: "Đang khám", tone: "success" },
    COMPLETED: { label: "Đã hoàn thành", tone: "success" },
    CANCELLED: { label: "Đã hủy", tone: "neutral" },
    NO_SHOW: { label: "Không đến", tone: "warning" },
  };

export function DoctorSchedule() {
  const today = todayIsoDate();
  const [selectedDate, setSelectedDate] = useState(today);
  const [period, setPeriod] = useState<Period>("week");
  const [view, setView] = useState<View>("grid");
  const [loadedShifts, setLoadedShifts] = useState<{
    key: string;
    items: Shift[];
    error: string;
  } | null>(null);
  const [reload, setReload] = useState(0);
  const [selectedShift, setSelectedShift] = useState<Shift | null>(null);
  const [loadedShiftAppointments, setLoadedShiftAppointments] = useState<{
    shift: Shift;
    items: ShiftAppointment[] | null;
    error: string;
  } | null>(null);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<
    string | null
  >(null);

  const days = useMemo(() => {
    const firstDay =
      period === "week" ? startOfWeek(selectedDate) : selectedDate;
    return Array.from({ length: period === "week" ? 7 : 1 }, (_, index) =>
      addDays(firstDay, index),
    );
  }, [period, selectedDate]);
  const firstDay = days[0];
  const lastDay = days[days.length - 1];
  const rangeKey = `${firstDay}|${lastDay}|${reload}`;
  const currentShiftLoad = loadedShifts?.key === rangeKey ? loadedShifts : null;
  const shifts = currentShiftLoad?.items ?? null;
  const error = currentShiftLoad?.error ?? "";
  const currentAppointmentLoad =
    selectedShift && loadedShiftAppointments?.shift === selectedShift
      ? loadedShiftAppointments
      : null;
  const shiftAppointments = currentAppointmentLoad?.items ?? null;
  const shiftAppointmentsError = currentAppointmentLoad?.error ?? "";

  useEffect(() => {
    const controller = new AbortController();
    const key = `${firstDay}|${lastDay}|${reload}`;
    const shiftParams = new URLSearchParams({
      from: new Date(`${firstDay}T00:00:00+07:00`).toISOString(),
      to: new Date(`${addDays(lastDay, 1)}T00:00:00+07:00`).toISOString(),
    });
    apiRequest<{ items: Shift[] }>(`/api/v1/doctors/me/shifts?${shiftParams}`, {
      signal: controller.signal,
    })
      .then((schedule) =>
        setLoadedShifts({ key, items: schedule.items, error: "" }),
      )
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setLoadedShifts({ key, items: [], error: messageFromError(cause) });
      });
    return () => controller.abort();
  }, [firstDay, lastDay, reload]);

  useEffect(() => {
    if (!selectedShift) return;

    const shift = selectedShift;
    const controller = new AbortController();
    const from = localDateKey(shift.startsAt);
    const to = localDateKey(shift.endsAt);
    async function loadShiftAppointments() {
      try {
        const firstPage = await apiRequest<AppointmentPage>(
          `/api/v1/appointments?${new URLSearchParams({ from, to, page: "0", size: "100" })}`,
          { signal: controller.signal },
        );
        let items = firstPage.items;
        for (let page = 1; page < firstPage.totalPages; page += 1) {
          const nextPage = await apiRequest<AppointmentPage>(
            `/api/v1/appointments?${new URLSearchParams({ from, to, page: String(page), size: "100" })}`,
            { signal: controller.signal },
          );
          items = items.concat(nextPage.items);
        }
        if (controller.signal.aborted) return;
        const shiftStart = new Date(shift.startsAt).getTime();
        const shiftEnd = new Date(shift.endsAt).getTime();
        setLoadedShiftAppointments({
          shift,
          items: items.filter(
            (appointment) =>
              new Date(appointment.startTime).getTime() < shiftEnd &&
              new Date(appointment.endTime).getTime() > shiftStart,
          ),
          error: "",
        });
      } catch (cause) {
        if (!controller.signal.aborted)
          setLoadedShiftAppointments({
            shift,
            items: null,
            error: messageFromError(cause),
          });
      }
    }

    void loadShiftAppointments();
    return () => controller.abort();
  }, [selectedShift]);

  const shiftsByDay = useMemo(() => {
    const grouped = new Map<string, Shift[]>();
    const ordered = [...(shifts ?? [])].sort((a, b) =>
      a.startsAt.localeCompare(b.startsAt),
    );
    for (const shift of ordered) {
      const date = localDateKey(shift.startsAt);
      const dayShifts = grouped.get(date);
      if (dayShifts) dayShifts.push(shift);
      else grouped.set(date, [shift]);
    }
    return grouped;
  }, [shifts]);

  function movePeriod(direction: -1 | 1) {
    setSelectedDate((date) =>
      addDays(date, direction * (period === "week" ? 7 : 1)),
    );
  }

  function goToToday() {
    setSelectedDate(today);
  }

  const rangeLabel =
    period === "week"
      ? `${formatDate(firstDay)} – ${formatDate(lastDay)}`
      : `${weekdayShort(firstDay)} ${formatDate(firstDay)}`;
  const isLoading = shifts === null && !error;
  const hasShifts = Boolean(shifts?.length);
  const scheduleNotice = (
    <p
      role="status"
      className="flex items-center gap-3 p-4 text-sm text-muted-foreground"
    >
      <CalendarClock aria-hidden className="size-5 shrink-0 text-primary" />
      {isLoading
        ? "Đang tải lịch làm việc..."
        : "Không có ca làm việc trong khoảng thời gian này."}
    </p>
  );

  return (
    <div className="@container min-w-0 space-y-4">
      <PageHeader
        title="Lịch làm việc"
        description="Xem các ca làm việc của bạn theo tuần hoặc ngày."
      />

      <section
        aria-label="Điều khiển lịch"
        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border bg-card p-4"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Chuyển thời gian"
            className="flex items-center gap-1.5"
          >
            <Button
              variant="outline"
              size="icon"
              className="size-11"
              aria-label={period === "week" ? "Tuần trước" : "Ngày trước"}
              onClick={() => movePeriod(-1)}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Button
              variant="outline"
              className="h-11"
              disabled={days.includes(today)}
              onClick={goToToday}
            >
              Hôm nay
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="size-11"
              aria-label={period === "week" ? "Tuần sau" : "Ngày sau"}
              onClick={() => movePeriod(1)}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>

          <p
            className="flex items-center gap-2 text-sm font-semibold tabular-nums"
            aria-live="polite"
          >
            <CalendarDays
              aria-hidden
              className="size-4 shrink-0 text-primary"
            />
            {rangeLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ToggleGroup
            variant="outline"
            spacing={0}
            aria-label="Độ rộng lịch"
            value={[period]}
            onValueChange={(next) => {
              const value = next[0] as Period | undefined;
              if (value) setPeriod(value);
            }}
          >
            <ToggleGroupItem
              value="week"
              className={TOGGLE_ITEM_CLASS}
              aria-label="Xem theo tuần"
            >
              Tuần
            </ToggleGroupItem>
            <ToggleGroupItem
              value="day"
              className={TOGGLE_ITEM_CLASS}
              aria-label="Xem theo ngày"
            >
              Ngày
            </ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup
            variant="outline"
            spacing={0}
            aria-label="Kiểu hiển thị lịch"
            value={[view]}
            onValueChange={(next) => {
              const value = next[0] as View | undefined;
              if (value) setView(value);
            }}
          >
            <ToggleGroupItem
              value="grid"
              className={TOGGLE_ITEM_CLASS}
              aria-label="Xem dạng lưới"
            >
              Lưới
            </ToggleGroupItem>
            <ToggleGroupItem
              value="list"
              className={TOGGLE_ITEM_CLASS}
              aria-label="Xem dạng danh sách"
            >
              Danh sách
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </section>

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-sm"
        >
          <span className="text-destructive">{error}</span>
          <Button
            variant="outline"
            onClick={() => setReload((value) => value + 1)}
          >
            Thử lại
          </Button>
        </div>
      ) : view === "grid" ? (
        <div className="min-w-0 overflow-hidden rounded-xl border bg-card">
          <Table
            className={cn("table-fixed", period === "week" && "min-w-[60rem]")}
            aria-label={
              period === "week"
                ? "Lịch làm việc theo tuần"
                : "Lịch làm việc trong ngày"
            }
          >
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead
                  scope="col"
                  className="sticky left-0 z-10 w-28 border-r bg-card px-3 @3xl:w-36"
                >
                  Nhân viên
                </TableHead>
                {days.map((day) => (
                  <TableHead
                    key={day}
                    scope="col"
                    aria-current={day === today ? "date" : undefined}
                    className={cn(
                      "h-auto border-l py-2 text-center tabular-nums",
                      day === today &&
                        "bg-primary/10 font-semibold text-primary",
                    )}
                  >
                    <time dateTime={day} className="flex flex-col">
                      <span className="text-xs">{weekdayShort(day)}</span>
                      <span className="text-base font-semibold">
                        {day.slice(8, 10)}/{day.slice(5, 7)}
                      </span>
                    </time>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            {hasShifts ? (
              <TableBody>
                <TableRow className="align-top hover:bg-transparent">
                  <TableHead
                    scope="row"
                    className="sticky left-0 z-10 h-auto border-r bg-card px-3 py-4 align-top font-normal whitespace-normal"
                  >
                    <span className="block font-medium text-foreground">
                      Lịch của tôi
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Bác sĩ chỉnh hình
                    </span>
                  </TableHead>
                  {days.map((day) => (
                    <TableCell
                      key={day}
                      className={cn(
                        "border-l p-1.5 align-top",
                        day === today && "bg-primary/5",
                      )}
                    >
                      <div className="flex min-h-20 flex-col items-stretch gap-2">
                        {(shiftsByDay.get(day) ?? []).map((shift) => (
                          <ShiftButton
                            key={shift.id}
                            shift={shift}
                            onSelect={setSelectedShift}
                            className={
                              period === "day" ? "self-start px-3" : undefined
                            }
                          />
                        ))}
                      </div>
                    </TableCell>
                  ))}
                </TableRow>
              </TableBody>
            ) : null}
          </Table>
          {!hasShifts ? scheduleNotice : null}
        </div>
      ) : hasShifts ? (
        <ul aria-label="Ca làm việc theo ngày" className="space-y-3">
          {Array.from(shiftsByDay, ([day, dayShifts]) => (
            <li key={day}>
              <section
                aria-labelledby={`shift-day-${day}`}
                className={cn(
                  "grid gap-3 rounded-xl border bg-card p-4 @xl:grid-cols-[10rem_minmax(0,1fr)] @xl:items-start",
                  day === today && "border-primary/25 bg-primary/5",
                )}
              >
                <h2
                  id={`shift-day-${day}`}
                  className="flex items-center gap-2 font-semibold tabular-nums @xl:min-h-11"
                >
                  <CalendarDays
                    aria-hidden
                    className="size-4 shrink-0 text-primary"
                  />
                  <time
                    dateTime={day}
                    aria-current={day === today ? "date" : undefined}
                  >
                    {weekdayShort(day)}, {formatDate(day)}
                  </time>
                </h2>
                <ul className="flex flex-wrap gap-2">
                  {dayShifts.map((shift) => (
                    <li key={shift.id}>
                      <ShiftButton
                        shift={shift}
                        onSelect={setSelectedShift}
                        className="px-3"
                      />
                    </li>
                  ))}
                </ul>
              </section>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-xl border bg-card">{scheduleNotice}</div>
      )}

      <Sheet
        open={selectedShift !== null}
        onOpenChange={(open) => !open && setSelectedShift(null)}
      >
        <SheetContent className="motion-reduce:transition-none data-[side=right]:w-full data-[side=right]:overflow-hidden data-[side=right]:sm:max-w-xl">
          <SheetHeader className="shrink-0 gap-3 border-b pr-14 sm:pl-6">
            <SheetTitle>Chi tiết ca làm việc</SheetTitle>
            <SheetDescription className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-primary/5 px-3 py-2.5">
              {selectedShift ? (
                <>
                  <span className="inline-flex items-center gap-2">
                    <CalendarDays
                      aria-hidden
                      className="size-4 shrink-0 text-primary"
                    />
                    <time
                      dateTime={localDateKey(selectedShift.startsAt)}
                      className="font-medium tabular-nums"
                    >
                      {weekdayShort(localDateKey(selectedShift.startsAt))},{" "}
                      {formatDate(selectedShift.startsAt)}
                    </time>
                  </span>
                  <span className="inline-flex items-center gap-2 text-base font-semibold text-primary tabular-nums">
                    <Clock3 aria-hidden className="size-4 shrink-0" />
                    {shiftTime(selectedShift)}
                  </span>
                </>
              ) : (
                "Các lịch hẹn thuộc ca làm việc này."
              )}
            </SheetDescription>
          </SheetHeader>
          <section
            className="@container min-h-0 flex-1 overflow-y-auto px-4 pb-6 sm:px-6"
            aria-labelledby="shift-appointments-heading"
          >
            <h2
              id="shift-appointments-heading"
              className="mb-3 flex items-center gap-2 text-base font-semibold"
            >
              <CalendarClock aria-hidden className="size-4 text-primary" />
              Lịch hẹn trong ca
              {shiftAppointments ? (
                <span className="text-sm font-normal text-muted-foreground tabular-nums">
                  ({shiftAppointments.length})
                </span>
              ) : null}
            </h2>
            {shiftAppointmentsError ? (
              <div role="alert" className="rounded-lg border p-4 text-sm">
                <p className="text-destructive">{shiftAppointmentsError}</p>
                <Button
                  className="mt-3"
                  variant="outline"
                  onClick={() =>
                    setSelectedShift((shift) => (shift ? { ...shift } : null))
                  }
                >
                  Thử lại
                </Button>
              </div>
            ) : shiftAppointments === null ? (
              <p className="text-sm text-muted-foreground" aria-live="polite">
                Đang tải lịch hẹn trong ca...
              </p>
            ) : shiftAppointments.length === 0 ? (
              <p className="rounded-lg border p-4 text-sm text-muted-foreground">
                Không tìm thấy lịch hẹn trùng với thời gian ca này.
              </p>
            ) : (
              <ul className="space-y-3">
                {shiftAppointments.map((appointment) => {
                  const status = APPOINTMENT_STATUS[appointment.status] ?? {
                    label: "Chưa xác định",
                    tone: "neutral" as const,
                  };
                  return (
                    <li
                      key={appointment.id}
                      className="grid gap-3 rounded-xl border bg-card p-3 @md:grid-cols-[minmax(0,1fr)_auto] @md:items-center"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <time
                          dateTime={appointment.startTime}
                          className="shrink-0 rounded-lg bg-primary/5 px-2 py-1.5 font-semibold text-primary tabular-nums"
                        >
                          {formatTime(appointment.startTime)}
                        </time>
                        <div className="min-w-0 space-y-1 wrap-anywhere">
                          <p className="font-semibold">
                            {appointment.patientName ?? "Chưa có tên bệnh nhân"}
                          </p>
                          {appointment.patientCode ? (
                            <p className="text-xs text-muted-foreground">
                              Mã bệnh nhân: {appointment.patientCode}
                            </p>
                          ) : null}
                          <p className="text-sm text-muted-foreground">
                            {appointment.serviceName ?? "Chưa xác định dịch vụ"}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 @md:flex-col @md:items-end @md:border-0 @md:pt-0">
                        <StatusBadge tone={status.tone}>
                          {status.label}
                        </StatusBadge>
                        <Button
                          variant="outline"
                          className="h-10 text-primary"
                          onClick={() => {
                            setSelectedAppointmentId(appointment.id);
                            setSelectedShift(null);
                          }}
                        >
                          Xem hồ sơ
                          <ChevronRight aria-hidden />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </SheetContent>
      </Sheet>
      <DoctorAppointmentDetailSheet
        appointmentId={selectedAppointmentId}
        onClose={() => setSelectedAppointmentId(null)}
      />
    </div>
  );
}
