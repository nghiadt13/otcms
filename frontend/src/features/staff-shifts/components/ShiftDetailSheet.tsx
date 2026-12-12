"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, Check, Ellipsis, X } from "lucide-react";
import { DetailList } from "@/components/admin/DetailList";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ConfirmActionDialog } from "@/components/admin/ConfirmActionDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isApiError } from "@/lib/api/apiError";
import { messageFromError } from "@/lib/messages/appMessages";
import { notifyError, notifySuccess } from "@/lib/messages/notify";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ROOM_TYPE_LABELS } from "@/lib/domain/clinicCategories";
import { ROLE_LABELS } from "@/lib/domain/clinicRoles";
import {
  getDoctorShiftSlots,
  publishDoctorShift,
  setDoctorShiftSlotBlocked,
  cancelDutySlot,
  restoreDutySlot,
  reassignDutySlot,
  previewDutySlotReassignment,
  listUnavailableStaffIds,
} from "../api/shiftApi";
import type { DutySlotReassignmentPreview } from "../api/shiftApi";
import type { DoctorShiftSlotStatus, Shift, StaffOption } from "../types/shift";
import {
  shiftDisplayPeriods,
  shiftPeriodLabel,
  shiftPeriods,
} from "../utils/shiftPresentation";
import { dayMonthYear } from "../utils/shiftWeekRange";

type ShiftDetailSheetProps = {
  shift: Shift | null;
  period?: string;
  onOpenChange: (open: boolean) => void;
  onEdit: (shift: Shift) => void;
  onDelete?: (shift: Shift) => void;
  staffOptions?: StaffOption[];
  onUpdated: () => void;
};

const STATUS_LABELS: Record<DoctorShiftSlotStatus, string> = {
  AVAILABLE: "Còn trống",
  BOOKED: "Đã đặt",
  RESERVED: "Đang giữ",
  BLOCKED: "Đã khóa",
  PAST: "Đã qua",
  UNPUBLISHED: "Chưa công bố",
};

function localTime(iso: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

type DutySlot = {
  shiftId: string;
  cancelled: boolean;
  start: number;
  end: number;
  startsAt: string;
  endsAt: string;
};

function makeDutySlots(shift: Shift): DutySlot[] {
  const toMinutes = (value: string) => {
    const [hours, minutes] = value.split(":").map(Number);
    return hours * 60 + minutes;
  };
  const dayStart = new Date(`${shift.date}T00:00:00+07:00`).getTime();
  const start = shift.startsAt
    ? (new Date(shift.startsAt).getTime() - dayStart) / 60_000
    : toMinutes(shift.startTime);
  let end = shift.endsAt
    ? (new Date(shift.endsAt).getTime() - dayStart) / 60_000
    : toMinutes(shift.endTime);
  if (!shift.endsAt && end <= start) end += 24 * 60;

  const slots: DutySlot[] = [];
  // Date cắt phần giây sau mili giây; giữ nguyên biên do backend cung cấp.
  const fractionalSeconds = shift.startsAt?.match(
    /(\.\d+)(?:Z|[+-]\d\d:\d\d)$/,
  )?.[1];
  const isoAt = (minute: number) => {
    const iso = new Date(dayStart + Math.round(minute * 60_000)).toISOString();
    return fractionalSeconds
      ? iso.replace(/\.\d{3}Z$/, `${fractionalSeconds}Z`)
      : iso;
  };
  for (let cursor = start; cursor < end; cursor += 60) {
    const slotEnd = Math.min(cursor + 60, end);
    slots.push({
      shiftId: shift.id,
      cancelled: shift.segmentStatus === "CANCELLED",
      start: cursor,
      end: slotEnd,
      startsAt:
        cursor === start && shift.startsAt ? shift.startsAt : isoAt(cursor),
      endsAt: slotEnd === end && shift.endsAt ? shift.endsAt : isoAt(slotEnd),
    });
  }
  return slots;
}

function formatMinute(minute: number) {
  const normalized = Math.floor(minute) % (24 * 60);
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
}

function shiftEndMs(shift: Shift): number {
  if (shift.endsAt) return new Date(shift.endsAt).getTime();
  const [startH, startM] = shift.startTime.split(":").map(Number);
  const [endH, endM] = shift.endTime.split(":").map(Number);
  const start = startH * 60 + startM;
  let end = endH * 60 + endM;
  if (end <= start) end += 24 * 60;
  return new Date(`${shift.date}T00:00:00+07:00`).getTime() + end * 60_000;
}

function overlapsPeriod(start: number, end: number, period?: string) {
  if (!period) return true;
  const bounds =
    period === "Ca sáng"
      ? [0, 720]
      : period === "Ca chiều"
        ? [720, 1020]
        : [1020, 1440];
  for (
    let day = Math.floor(start / 1440);
    day <= Math.floor(end / 1440);
    day++
  ) {
    if (start < day * 1440 + bounds[1] && end > day * 1440 + bounds[0])
      return true;
  }
  return false;
}

function DutySlotSection({
  shift,
  period,
  onCancel,
  onReassign,
  onRestore,
}: {
  shift: Shift;
  period?: string;
  onCancel: (slot: DutySlot) => void;
  onReassign: (slot: DutySlot) => void;
  onRestore: (slot: DutySlot) => void;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    refresh();
    const timer = window.setInterval(refresh, 10000);
    return () => window.clearInterval(timer);
  }, []);
  const slots = (shift.segments ?? [shift])
    .flatMap(makeDutySlots)
    .filter((slot) => overlapsPeriod(slot.start, slot.end, period));
  return (
    <section aria-label="Các khung nhân viên đang trực" className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Các khung đang trực</h3>
          <p className="text-sm text-muted-foreground">
            Chia theo từng giờ trong ca
          </p>
          {period ? (
            <p className="text-xs text-muted-foreground">
              Khung qua ranh giới buổi vẫn được thao tác toàn bộ.
            </p>
          ) : null}
        </div>
        <p className="shrink-0 text-sm font-semibold tabular-nums">
          {slots.length} khung trực
        </p>
      </div>
      {slots.length ? (
        <ol
          className="divide-y rounded-lg border"
          aria-label="Danh sách khung trực"
        >
          {slots.map((slot, index) => {
            const slotCanBeChanged =
              now !== null && new Date(slot.endsAt).getTime() > now;
            const ended =
              now !== null && new Date(slot.endsAt).getTime() <= now;
            const upcoming =
              now !== null && new Date(slot.startsAt).getTime() > now;
            return (
              <li
                key={`${slot.shiftId}:${slot.startsAt}`}
                className="flex items-center gap-3 px-3 py-3"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold tabular-nums text-secondary-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium tabular-nums">
                    {formatMinute(slot.start)}–{formatMinute(slot.end)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {Math.ceil(slot.end - slot.start)} phút
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {formatMinute(slot.start) === formatMinute(slot.end)
                      ? shiftPeriodLabel(formatMinute(slot.start))
                      : shiftPeriods(
                          formatMinute(slot.start),
                          formatMinute(slot.end),
                        )
                          .map(
                            (period) =>
                              `${period.label}: ${period.start}–${period.end}`,
                          )
                          .join(" · ")}
                  </span>
                </span>
                <div className="ml-auto flex shrink-0 items-center gap-2">
                  <StatusBadge
                    tone={
                      slot.cancelled || ended || upcoming
                        ? "neutral"
                        : "success"
                    }
                    className="h-6 gap-1.5"
                  >
                    <Check aria-hidden="true" className="size-3.5" />
                    {slot.cancelled
                      ? "Đã hủy"
                      : ended
                        ? "Đã kết thúc"
                        : upcoming
                          ? "Sắp trực"
                          : "Đang trực"}
                  </StatusBadge>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="outline"
                          size="icon-lg"
                          disabled={!slotCanBeChanged}
                          title={
                            !slotCanBeChanged
                              ? "Khung trực đã kết thúc, chỉ xem"
                              : undefined
                          }
                          aria-label={
                            slotCanBeChanged
                              ? `Thao tác với khung ${formatMinute(slot.start)}–${formatMinute(slot.end)}`
                              : `Khung ${formatMinute(slot.start)}–${formatMinute(slot.end)} đã kết thúc, chỉ xem`
                          }
                        />
                      }
                    >
                      <Ellipsis aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {slot.cancelled ? (
                        <DropdownMenuItem onClick={() => onRestore(slot)}>
                          Mở lại khung trực
                        </DropdownMenuItem>
                      ) : (
                        <>
                          <DropdownMenuItem onClick={() => onReassign(slot)}>
                            <ArrowLeftRight aria-hidden="true" />
                            Chuyển cho nhân viên khác
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => onCancel(slot)}
                          >
                            <X aria-hidden="true" />
                            Hủy khung trực
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="rounded-md border border-dashed px-3 py-4 text-sm text-muted-foreground">
          Khung giờ của ca chưa hợp lệ. Hãy sửa giờ bắt đầu và kết thúc.
        </p>
      )}
    </section>
  );
}

type DoctorShiftSlotSectionProps = {
  shift: Shift;
  period?: string;
  canManageSlots: boolean;
  onUpdated: () => void;
};

function DoctorShiftSlotSection({
  shift,
  period,
  canManageSlots,
  onUpdated,
}: DoctorShiftSlotSectionProps) {
  const [slotData, setSlotData] = useState<Awaited<
    ReturnType<typeof getDoctorShiftSlots>
  > | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const bookingPublished =
    slotData?.bookingPublished ?? shift.bookingPublished ?? false;
  const visibleSlots =
    slotData?.slots.filter((slot) => {
      const start = new Date(slot.startTime).getTime();
      const end = new Date(slot.endTime).getTime();
      const dayStart = new Date(`${shift.date}T00:00:00+07:00`).getTime();
      return overlapsPeriod(
        (start - dayStart) / 60000,
        (end - dayStart) / 60000,
        period,
      );
    }) ?? [];

  useEffect(() => {
    const controller = new AbortController();
    getDoctorShiftSlots(shift.staffId, shift.id, controller.signal)
      .then(setSlotData)
      .catch(() => {
        if (!controller.signal.aborted)
          setSlotError("Không tải được danh sách slot.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingSlots(false);
      });
    return () => controller.abort();
  }, [shift.id, shift.staffId]);

  async function refreshSlots() {
    setLoadingSlots(true);
    setSlotError(null);
    try {
      setSlotData(await getDoctorShiftSlots(shift.staffId, shift.id));
    } catch {
      setSlotError("Không tải được danh sách slot.");
    } finally {
      setLoadingSlots(false);
    }
  }

  async function publish() {
    setPending("publish");
    setSlotError(null);
    try {
      await publishDoctorShift(shift.staffId, shift.id);
      setSlotData(await getDoctorShiftSlots(shift.staffId, shift.id));
      onUpdated();
    } catch {
      setSlotError("Không thể công bố ca. Hãy tải lại và thử lại.");
    } finally {
      setPending(null);
    }
  }

  async function toggleSlot(startTime: string, blocked: boolean) {
    setPending(startTime);
    setSlotError(null);
    try {
      await setDoctorShiftSlotBlocked(
        shift.staffId,
        shift.id,
        startTime,
        blocked,
      );
      setSlotData(await getDoctorShiftSlots(shift.staffId, shift.id));
      onUpdated();
    } catch {
      setSlotError(
        "Slot đã thay đổi hoặc đang có lịch hẹn. Tải lại danh sách để xem trạng thái mới.",
      );
      try {
        setSlotData(await getDoctorShiftSlots(shift.staffId, shift.id));
      } catch {
        // Keep the mutation error visible if refreshing also fails.
      }
    } finally {
      setPending(null);
    }
  }

  return (
    <section aria-label="Slot lịch khám" className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Slot lịch khám</h3>
          <p className="text-sm text-muted-foreground">
            {bookingPublished ? "Đã công bố" : "Bản nháp · chưa nhận lịch"}
          </p>
        </div>
        {!bookingPublished &&
        canManageSlots &&
        !loadingSlots &&
        (!slotData || slotData.slots.some((slot) => slot.status !== "PAST")) ? (
          <Button size="sm" onClick={publish} disabled={pending !== null}>
            {pending === "publish" ? "Đang công bố…" : "Công bố ca"}
          </Button>
        ) : null}
      </div>
      {slotData && !period ? (
        <section
          className="rounded-lg border bg-muted/20 p-3"
          aria-label="Tổng hợp slot trong ca"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold">Tổng slot trong ca</h4>
              <p className="text-xs text-muted-foreground">
                Khung giờ khám của nhân viên này
              </p>
            </div>
            <p className="shrink-0 text-2xl font-semibold tabular-nums text-foreground">
              {slotData.counts.total}
              <span className="ml-1 text-sm font-medium">slot</span>
            </p>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[
              ["Còn trống", slotData.counts.available],
              ["Đã đặt", slotData.counts.booked],
              ["Đang giữ", slotData.counts.reserved],
              ["Đã khóa", slotData.counts.blocked],
              ["Đã qua", slotData.counts.past],
              ["Chưa công bố", slotData.counts.unpublished],
            ].map(([label, count]) => (
              <div key={label} className="rounded-md bg-background px-2.5 py-2">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums">
                  {count}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {loadingSlots ? (
        <p role="status" className="text-sm text-muted-foreground">
          Đang tải slot…
        </p>
      ) : null}
      {slotError ? (
        <div role="alert" className="space-y-2 text-sm text-destructive">
          <p>{slotError}</p>
          <Button variant="outline" size="sm" onClick={refreshSlots}>
            Tải lại
          </Button>
        </div>
      ) : null}
      {visibleSlots.length ? (
        <ul className="divide-y rounded-md border" aria-label="Danh sách slot">
          {visibleSlots.map((slot) => {
            const lockable = canManageSlots && slot.status === "AVAILABLE";
            const unlockable = canManageSlots && slot.status === "BLOCKED";
            return (
              <li
                key={slot.startTime}
                className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
              >
                <span className="tabular-nums">
                  {localTime(slot.startTime)}–{localTime(slot.endTime)}
                </span>
                <span className="text-muted-foreground">
                  {STATUS_LABELS[slot.status]}
                </span>
                {lockable ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending !== null}
                    onClick={() => toggleSlot(slot.startTime, true)}
                  >
                    {pending === slot.startTime ? "Đang khóa…" : "Khóa"}
                  </Button>
                ) : null}
                {unlockable ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending !== null}
                    onClick={() => toggleSlot(slot.startTime, false)}
                  >
                    {pending === slot.startTime ? "Đang mở…" : "Mở khóa"}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

/** Admin details for a shift; doctor shifts also show their computed appointment slots. */
export function ShiftDetailSheet({
  shift,
  period,
  onOpenChange,
  onEdit,
  onDelete,
  staffOptions = [],
  onUpdated,
}: ShiftDetailSheetProps) {
  const isDoctorShift = shift?.role === "ORTHOPEDIC_DOCTOR";
  const canEdit = Boolean(shift?.allowedActions.includes("edit"));
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    refresh();
    const timer = window.setInterval(refresh, 10000);
    return () => window.clearInterval(timer);
  }, []);
  const [cancelingSlot, setCancelingSlot] = useState<DutySlot | null>(null);
  const [reassigningSlot, setReassigningSlot] = useState<DutySlot | null>(null);
  const [targetStaffId, setTargetStaffId] = useState("");
  const [reassignPending, setReassignPending] = useState(false);
  const [preview, setPreview] = useState<DutySlotReassignmentPreview | null>(
    null,
  );
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [unavailableStaffIds, setUnavailableStaffIds] = useState<Set<string>>(
    () => new Set(),
  );
  const sameRoleStaff = shift
    ? staffOptions.filter(
        (staff) => staff.role === shift.role && staff.staffId !== shift.staffId,
      )
    : [];

  useEffect(() => {
    if (!reassigningSlot) return;
    const controller = new AbortController();
    listUnavailableStaffIds(
      reassigningSlot.startsAt,
      reassigningSlot.endsAt,
      controller.signal,
    )
      .then((ids) => {
        if (controller.signal.aborted) return;
        const nextSet = new Set(ids);
        setUnavailableStaffIds(nextSet);
        setTargetStaffId((current) => {
          if (current && !nextSet.has(current)) return current;
          const fallback =
            sameRoleStaff.find((staff) => !nextSet.has(staff.staffId))
              ?.staffId ?? "";
          if (!fallback) {
            setPreview(null);
            setPreviewLoading(false);
          } else if (isDoctorShift) {
            setPreview(null);
            setPreviewError(null);
            setPreviewLoading(true);
          }
          return fallback;
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setUnavailableStaffIds(new Set());
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- đồng bộ theo khung đang mở
  }, [reassigningSlot]);

  useEffect(() => {
    if (!isDoctorShift || !reassigningSlot || !targetStaffId) return;
    const controller = new AbortController();
    previewDutySlotReassignment(
      reassigningSlot.shiftId,
      reassigningSlot.startsAt,
      reassigningSlot.endsAt,
      targetStaffId,
      controller.signal,
    )
      .then((result) => {
        if (!controller.signal.aborted) setPreview(result);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setPreviewError(
            isApiError(error)
              ? messageFromError(error)
              : "Không thể xem trước tác động. Hãy thử lại trước khi chuyển khung trực.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setPreviewLoading(false);
      });
    return () => controller.abort();
  }, [isDoctorShift, reassigningSlot, targetStaffId, previewAttempt]);

  async function handleCancelSlot() {
    if (!shift || !cancelingSlot) return;
    try {
      await cancelDutySlot(
        cancelingSlot.shiftId,
        cancelingSlot.startsAt,
        cancelingSlot.endsAt,
      );
      notifySuccess("Đã hủy khung trực.");
      setCancelingSlot(null);
      onOpenChange(false);
      onUpdated();
    } catch (error) {
      notifyError(error);
      if (isApiError(error) && error.code === "MSG-33") {
        setCancelingSlot(null);
        onOpenChange(false);
        onUpdated();
        return;
      }
      throw error;
    }
  }

  async function handleRestoreSlot(slot: DutySlot) {
    try {
      await restoreDutySlot(slot.shiftId);
      notifySuccess("Đã mở lại khung trực.");
      onOpenChange(false);
      onUpdated();
    } catch (error) {
      notifyError(error);
    }
  }

  async function handleReassignSlot() {
    if (
      !shift ||
      !reassigningSlot ||
      !targetStaffId ||
      (isDoctorShift && (!preview || !preview.canConfirm || previewLoading))
    )
      return;
    setReassignPending(true);
    try {
      await reassignDutySlot(
        reassigningSlot.shiftId,
        reassigningSlot.startsAt,
        reassigningSlot.endsAt,
        targetStaffId,
      );
      notifySuccess("Đã chuyển khung trực.");
      setReassigningSlot(null);
      setTargetStaffId("");
      onOpenChange(false);
      onUpdated();
    } catch (error) {
      notifyError(error);
      if (isDoctorShift) {
        setPreview(null);
        setPreviewLoading(true);
        setPreviewError(null);
        setPreviewAttempt((value) => value + 1);
      }
      if (isApiError(error) && error.code === "MSG-33") {
        setReassigningSlot(null);
        onOpenChange(false);
        onUpdated();
      }
    } finally {
      setReassignPending(false);
    }
  }

  return (
    <Sheet open={shift !== null} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col data-[side=right]:sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {shift
              ? `${
                  period ??
                  shiftDisplayPeriods(shift)
                    .map((item) => item.label)
                    .join(" / ")
                } · Chi tiết ca`
              : "Chi tiết ca làm việc"}
          </SheetTitle>
          <SheetDescription>
            {isDoctorShift
              ? "Công bố ca để mở nhận lịch; các slot được tính từ ca và lịch hẹn hiện có."
              : "Thông tin ca làm việc của nhân viên."}
          </SheetDescription>
        </SheetHeader>
        {shift ? (
          <div className="flex-1 space-y-5 overflow-y-auto px-4">
            <DetailList
              items={[
                {
                  label: "Nhân viên",
                  value: `${shift.staffName} · ${ROLE_LABELS[shift.role]}`,
                },
                {
                  label: "Ngày",
                  value: (
                    <span className="tabular-nums">
                      {dayMonthYear(shift.date)}
                    </span>
                  ),
                },
                {
                  label: "Giờ",
                  value: (
                    <span className="tabular-nums">
                      {shift.startTime}–{shift.endTime}
                    </span>
                  ),
                },
                {
                  label: "Phòng",
                  value: `${shift.roomName} · ${ROOM_TYPE_LABELS[shift.roomCategory]}`,
                },
              ]}
            />
            <DutySlotSection
              key={`${shift.id}:${shift.startTime}:${shift.endTime}`}
              shift={shift}
              period={period}
              onCancel={setCancelingSlot}
              onRestore={(slot) => {
                void handleRestoreSlot(slot);
              }}
              onReassign={(slot) => {
                setPreview(null);
                setPreviewError(null);
                setUnavailableStaffIds(new Set());
                setPreviewLoading(Boolean(isDoctorShift && sameRoleStaff[0]));
                setTargetStaffId(sameRoleStaff[0]?.staffId ?? "");
                setReassigningSlot(slot);
              }}
            />
            {isDoctorShift ? (
              <p className="text-xs text-muted-foreground">
                Lịch hẹn và lượt khám bị ảnh hưởng sẽ được xem trước khi chuyển;
                khi hủy khung, hãy xử lý lịch hẹn riêng.
              </p>
            ) : null}
            {isDoctorShift
              ? (shift.segments ?? [shift])
                  .filter((segment) => segment.segmentStatus !== "CANCELLED")
                  .map((segment) => (
                    <DoctorShiftSlotSection
                      key={`${segment.staffId}:${segment.id}`}
                      shift={segment}
                      period={period}
                      canManageSlots={
                        segment.allowedActions.includes("edit") ||
                        (now !== null && shiftEndMs(segment) > now)
                      }
                      onUpdated={onUpdated}
                    />
                  ))
              : null}
          </div>
        ) : null}
        <div className="mt-auto flex justify-end gap-2 border-t p-4">
          {shift?.allowedActions.includes("delete") && onDelete ? (
            <Button variant="destructive" onClick={() => onDelete(shift)}>
              Xóa ca
            </Button>
          ) : null}
          {shift && canEdit ? (
            <Button variant="outline" onClick={() => onEdit(shift)}>
              Sửa ca
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        </div>
      </SheetContent>
      <ConfirmActionDialog
        open={cancelingSlot !== null}
        onOpenChange={(open) => {
          if (!open) setCancelingSlot(null);
        }}
        title="Hủy khung trực?"
        description={
          cancelingSlot
            ? `Khung ${formatMinute(cancelingSlot.start)}–${formatMinute(cancelingSlot.end)} của ${shift?.staffName} sẽ bị gỡ khỏi ca.`
            : ""
        }
        confirmLabel="Hủy khung trực"
        pendingLabel="Đang hủy…"
        destructive
        onConfirm={handleCancelSlot}
      />
      <Dialog
        open={reassigningSlot !== null}
        onOpenChange={(open) => {
          if (!open && !reassignPending) {
            setReassigningSlot(null);
            setTargetStaffId("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Chuyển khung trực</DialogTitle>
            <DialogDescription>
              {reassigningSlot && shift
                ? `Chuyển ${formatMinute(reassigningSlot.start)}–${formatMinute(reassigningSlot.end)} của ${shift.staffName} cho nhân viên cùng chức vụ.`
                : "Chọn nhân viên cùng chức vụ để nhận khung trực."}
            </DialogDescription>
          </DialogHeader>
          {sameRoleStaff.length ? (
            <label className="space-y-2 text-sm font-medium">
              Nhân viên nhận khung
              <NativeSelect
                value={targetStaffId}
                onChange={(event) => {
                  if (event.target.value === targetStaffId) return;
                  setPreview(null);
                  setPreviewError(null);
                  setPreviewLoading(
                    Boolean(isDoctorShift && event.target.value),
                  );
                  setTargetStaffId(event.target.value);
                }}
                className="w-full"
              >
                <NativeSelectOption value="">Chọn nhân viên</NativeSelectOption>
                {sameRoleStaff.map((staff) => {
                  const isUnavailable = unavailableStaffIds.has(staff.staffId);
                  return (
                    <NativeSelectOption
                      key={staff.staffId}
                      value={staff.staffId}
                      disabled={isUnavailable}
                    >
                      {isUnavailable
                        ? `${staff.fullName} (Đã báo nghỉ/bận)`
                        : staff.fullName}
                    </NativeSelectOption>
                  );
                })}
              </NativeSelect>
              {sameRoleStaff.every((staff) =>
                unavailableStaffIds.has(staff.staffId),
              ) ? (
                <p className="text-xs font-normal text-muted-foreground">
                  Tất cả nhân viên cùng chức vụ đều đã được duyệt báo nghỉ/bận
                  trong khung giờ này.
                </p>
              ) : null}
            </label>
          ) : (
            <p className="text-sm text-muted-foreground">
              Không có nhân viên cùng chức vụ để nhận khung này.
            </p>
          )}
          {isDoctorShift && targetStaffId && previewLoading ? (
            <p role="status" className="text-sm text-muted-foreground">
              Đang kiểm tra lịch hẹn và lượt khám…
            </p>
          ) : null}
          {isDoctorShift && targetStaffId && previewError ? (
            <div role="alert" className="space-y-2 text-sm text-destructive">
              <p>{previewError}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPreviewError(null);
                  setPreviewLoading(true);
                  setPreviewAttempt((value) => value + 1);
                }}
              >
                Thử lại
              </Button>
            </div>
          ) : null}
          {isDoctorShift && preview && !previewLoading ? (
            <div
              aria-label="Tác động đến lịch hẹn"
              className="max-h-72 space-y-2.5 overflow-y-auto text-sm"
            >
              {(
                [
                  [
                    "TRANSFER",
                    "Lịch sẽ chuyển",
                    "border-primary/30 bg-primary/5 text-primary",
                    "Chuyển sang BS nhận",
                  ],
                  [
                    "RETAIN",
                    "Bác sĩ cũ tiếp tục phụ trách",
                    "border-border bg-muted/40 text-muted-foreground",
                    "Giữ BS cũ",
                  ],
                  [
                    "BLOCKED",
                    "Không thể điều phối",
                    "border-destructive/30 bg-destructive/5 text-destructive",
                    "Cần xử lý trước",
                  ],
                ] as const
              ).map(([disposition, label, badgeClass, badgeText]) => {
                const items = preview.items.filter(
                  (item) => item.disposition === disposition,
                );
                return (
                  <section key={disposition} className="rounded-lg border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold">
                        {label} ({items.length})
                      </h3>
                      {items.length > 0 ? (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-xs font-medium ${badgeClass}`}
                        >
                          {badgeText}
                        </span>
                      ) : null}
                    </div>
                    {items.length ? (
                      <ul className="mt-2 space-y-1.5">
                        {items.map((item) => (
                          <li
                            key={item.appointmentId}
                            className="rounded-md bg-muted/40 px-3 py-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium tabular-nums">
                                {localTime(item.startsAt)}–
                                {localTime(item.endsAt)}
                              </span>
                            </div>
                            {item.reason ? (
                              <p className="mt-1 text-xs text-muted-foreground">
                                {item.reason}
                              </p>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </section>
                );
              })}
              {!preview.canConfirm ? (
                <p
                  role="alert"
                  className="rounded-md bg-destructive/10 px-3 py-2 text-destructive"
                >
                  Cần xử lý các ảnh hưởng trước khi chuyển khung trực.
                </p>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={reassignPending}
              onClick={() => setReassigningSlot(null)}
            >
              Hủy
            </Button>
            <Button
              disabled={
                !targetStaffId ||
                reassignPending ||
                (isDoctorShift && (previewLoading || !preview?.canConfirm))
              }
              onClick={() => void handleReassignSlot()}
            >
              {reassignPending ? "Đang chuyển…" : "Chuyển slot"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Sheet>
  );
}
