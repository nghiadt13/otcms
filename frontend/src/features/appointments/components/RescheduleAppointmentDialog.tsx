"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  formatDateTime,
  formatTime,
  todayIsoDate,
} from "@/lib/format/formatDate";
import { messageFromError } from "@/lib/messages/appMessages";
import { notifyError, notifySuccess } from "@/lib/messages/notify";
import { cn } from "@/lib/utils";

export type RescheduleSlot = {
  doctorId: string;
  doctorDisplayName: string;
  startTime: string;
};

type DoctorGroup = {
  doctorId: string;
  doctorDisplayName: string;
  slots: RescheduleSlot[];
};

function clinicHour(iso: string): number {
  const hourStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    hour12: false,
  }).format(new Date(iso));
  return Number.parseInt(hourStr, 10);
}

function groupSlotsByShift(slots: RescheduleSlot[]) {
  const morning: RescheduleSlot[] = [];
  const afternoon: RescheduleSlot[] = [];
  const evening: RescheduleSlot[] = [];
  for (const slot of slots) {
    const hour = clinicHour(slot.startTime);
    if (hour < 12) morning.push(slot);
    else if (hour < 18) afternoon.push(slot);
    else evening.push(slot);
  }
  return [
    { key: "morning", label: "Ca sáng", slots: morning },
    { key: "afternoon", label: "Ca chiều", slots: afternoon },
    { key: "evening", label: "Ca tối", slots: evening },
  ].filter((group) => group.slots.length > 0);
}

export function RescheduleAppointmentDialog({
  open,
  onClose,
  loadSlots,
  onConfirm,
  currentDoctorId,
  requireReason = true,
  minDate,
  maxDate: maxDateProp,
  emptySlotHint,
}: {
  open: boolean;
  onClose: () => void;
  /** R3 has a success toast only for doctor reassignment (MSG-27); a time-only change shows none yet. */
  currentDoctorId?: string | null;
  requireReason?: boolean;
  minDate?: string;
  maxDate?: string;
  emptySlotHint?: string;
  loadSlots: (date: string, signal: AbortSignal) => Promise<RescheduleSlot[]>;
  onConfirm: (slot: RescheduleSlot, reason: string) => Promise<void>;
}) {
  const [date, setDate] = useState(todayIsoDate());
  const [slots, setSlots] = useState<RescheduleSlot[] | null>(null);
  const [selectedDoctorId, setSelectedDoctorId] = useState("");
  const [selectedStartTime, setSelectedStartTime] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const loadSlotsRef = useRef(loadSlots);
  useEffect(() => {
    loadSlotsRef.current = loadSlots;
  }, [loadSlots]);

  const today = todayIsoDate();
  const effectiveMinDate = minDate && minDate > today ? minDate : today;
  const maxDate = (() => {
    if (maxDateProp) return maxDateProp;
    const [y, m, d] = today.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 7));
    return dt.toISOString().slice(0, 10);
  })();
  const pastDate = date !== "" && date < effectiveMinDate;
  const tooFarDate = date !== "" && date > maxDate;
  const invalidDate = pastDate || tooFarDate;

  const doctorGroups = useMemo<DoctorGroup[]>(() => {
    if (!slots) return [];
    const map = new Map<string, DoctorGroup>();
    for (const slot of slots) {
      const existing = map.get(slot.doctorId);
      if (existing) {
        existing.slots.push(slot);
      } else {
        map.set(slot.doctorId, {
          doctorId: slot.doctorId,
          doctorDisplayName: slot.doctorDisplayName,
          slots: [slot],
        });
      }
    }
    return Array.from(map.values());
  }, [slots]);

  useEffect(() => {
    if (!open || !date || invalidDate) return;
    const controller = new AbortController();
    loadSlotsRef
      .current(date, controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        setSlots(items);
        setError("");
        setSelectedStartTime("");
        const uniqueDoctors = Array.from(new Set(items.map((i) => i.doctorId)));
        if (uniqueDoctors.length === 1) {
          setSelectedDoctorId(uniqueDoctors[0]);
        } else if (currentDoctorId && uniqueDoctors.includes(currentDoctorId)) {
          setSelectedDoctorId(currentDoctorId);
        } else {
          setSelectedDoctorId("");
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(messageFromError(cause));
      });
    return () => controller.abort();
  }, [open, date, invalidDate, currentDoctorId]);

  const activeDoctor =
    doctorGroups.find((d) => d.doctorId === selectedDoctorId) ?? null;
  const selectedSlot =
    activeDoctor?.slots.find((s) => s.startTime === selectedStartTime) ?? null;

  async function submit() {
    if (!selectedSlot || invalidDate || (requireReason && !reason.trim()))
      return;
    setPending(true);
    try {
      await onConfirm(selectedSlot, reason.trim());
      if (requireReason && selectedSlot.doctorId !== currentDoctorId)
        notifySuccess("MSG-27", { doctor: selectedSlot.doctorDisplayName });
      setReason("");
      onClose();
    } catch (cause) {
      notifyError(cause);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value && !pending) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Đổi lịch hẹn</DialogTitle>
          <DialogDescription>
            {requireReason
              ? "Chọn ngày khám, bác sĩ và giờ còn trống, rồi nhập lý do."
              : "Chọn ngày khám, bác sĩ và giờ khám phù hợp."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <label className="grid gap-1.5 text-sm font-medium">
            <span>1. Ngày khám</span>
            <Input
              type="date"
              min={effectiveMinDate}
              max={maxDate}
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setSelectedDoctorId("");
                setSelectedStartTime("");
                setSlots(null);
              }}
            />
          </label>

          {pastDate ? (
            <p role="alert" className="text-sm text-destructive">
              Chọn ngày từ hôm nay.
            </p>
          ) : tooFarDate ? (
            <p role="alert" className="text-sm text-destructive">
              {maxDateProp
                ? "Chỉ hỗ trợ đổi lịch trong cùng tuần lịch (Thứ 2–Chủ nhật). Nếu muốn khám tuần sau, vui lòng hủy lịch (được hoàn phí nếu đã thanh toán và còn ≥ 2 giờ) rồi đặt lịch mới."
                : "Chỉ hỗ trợ dời lịch trong phạm vi tối đa 7 ngày kể từ hôm nay."}
            </p>
          ) : error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : !slots ? (
            <p className="text-sm text-muted-foreground">
              Đang tải lịch trống...
            </p>
          ) : doctorGroups.length === 0 ? (
            <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
              {emptySlotHint ??
                "Không có giờ trống trong ngày này. Vui lòng chọn ngày khác."}
            </p>
          ) : (
            <>
              <label className="grid gap-1.5 text-sm font-medium">
                <span>2. Bác sĩ</span>
                <select
                  aria-label="Bác sĩ"
                  className="min-h-11 rounded-md border bg-background px-3 py-2 text-sm"
                  value={selectedDoctorId}
                  onChange={(e) => {
                    setSelectedDoctorId(e.target.value);
                    setSelectedStartTime("");
                  }}
                >
                  <option value="">Chọn bác sĩ</option>
                  {doctorGroups.map((doc) => (
                    <option key={doc.doctorId} value={doc.doctorId}>
                      {doc.doctorDisplayName} ({doc.slots.length} giờ trống)
                    </option>
                  ))}
                </select>
              </label>

              {activeDoctor ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">3. Giờ khám</p>
                  <div
                    role="group"
                    aria-label="Giờ khám"
                    className="max-h-60 space-y-3 overflow-y-auto pr-1"
                  >
                    {groupSlotsByShift(activeDoctor.slots).map((shift) => (
                      <div key={shift.key} className="space-y-1.5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {shift.label} ({shift.slots.length})
                        </p>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {shift.slots.map((slot) => {
                            const active = selectedStartTime === slot.startTime;
                            return (
                              <button
                                key={slot.startTime}
                                type="button"
                                aria-pressed={active}
                                onClick={() =>
                                  setSelectedStartTime(slot.startTime)
                                }
                                className={cn(
                                  "min-h-11 rounded-lg border px-3 py-2 text-sm font-medium tabular-nums transition-colors",
                                  active
                                    ? "border-primary bg-primary text-primary-foreground shadow-xs"
                                    : "border-border bg-background text-foreground hover:border-primary/60 hover:bg-muted/50",
                                )}
                              >
                                {formatTime(slot.startTime)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Vui lòng chọn bác sĩ để xem các giờ khám còn trống.
                </p>
              )}
            </>
          )}

          {selectedSlot ? (
            <p
              role="status"
              className="rounded-lg border bg-muted/40 px-3 py-2 text-sm text-foreground"
            >
              Đã chọn:{" "}
              <span className="font-semibold">
                {formatDateTime(selectedSlot.startTime)}
              </span>{" "}
              · {selectedSlot.doctorDisplayName}
            </p>
          ) : null}

          {requireReason ? (
            <label className="grid gap-1.5 text-sm font-medium">
              <span>Lý do đổi giờ</span>
              <textarea
                className="min-h-20 rounded-md border bg-background p-2 text-sm"
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Đóng
          </Button>
          <Button
            disabled={
              pending ||
              invalidDate ||
              !selectedSlot ||
              (requireReason && !reason.trim())
            }
            onClick={() => void submit()}
          >
            Xác nhận
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
