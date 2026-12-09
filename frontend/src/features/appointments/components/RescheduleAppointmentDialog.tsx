"use client";

import { useEffect, useState } from "react";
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
import { todayIsoDate, formatDateTime } from "@/lib/format/formatDate";
import { messageFromError } from "@/lib/messages/appMessages";
import { notifyError, notifySuccess } from "@/lib/messages/notify";

export type RescheduleSlot = {
  doctorId: string;
  doctorDisplayName: string;
  startTime: string;
};
export function RescheduleAppointmentDialog({
  open,
  onClose,
  loadSlots,
  onConfirm,
  currentDoctorId,
  requireReason = true,
}: {
  open: boolean;
  onClose: () => void;
  /** R3 has a success toast only for doctor reassignment (MSG-27); a time-only change shows none yet. */
  currentDoctorId?: string | null;
  requireReason?: boolean;
  loadSlots: (date: string, signal: AbortSignal) => Promise<RescheduleSlot[]>;
  onConfirm: (slot: RescheduleSlot, reason: string) => Promise<void>;
}) {
  const [date, setDate] = useState(todayIsoDate());
  const [slots, setSlots] = useState<RescheduleSlot[] | null>(null);
  const [selection, setSelection] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const today = todayIsoDate();
  const maxDate = (() => {
    const [y, m, d] = today.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 7));
    return dt.toISOString().slice(0, 10);
  })();
  // Ngày quá khứ hoặc vượt quá 7 ngày không tải khung giờ và báo lỗi dưới ô.
  const pastDate = date !== "" && date < today;
  const tooFarDate = date !== "" && date > maxDate;
  const invalidDate = pastDate || tooFarDate;
  useEffect(() => {
    if (!open || !date || invalidDate) return;
    const controller = new AbortController();
    loadSlots(date, controller.signal)
      .then((items) => {
        setSlots(items);
        setError("");
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(messageFromError(cause));
      });
    return () => controller.abort();
  }, [open, date, invalidDate, loadSlots]);
  async function submit() {
    const slot = slots?.find(
      (item) => `${item.doctorId}|${item.startTime}` === selection,
    );
    if (!slot || invalidDate || (requireReason && !reason.trim())) return;
    setPending(true);
    try {
      await onConfirm(slot, reason.trim());
      if (requireReason && slot.doctorId !== currentDoctorId)
        notifySuccess("MSG-27", { doctor: slot.doctorDisplayName });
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Đổi lịch hẹn</DialogTitle>
          <DialogDescription>
            {requireReason
              ? "Chọn giờ và bác sĩ còn trống, rồi nhập lý do."
              : "Chọn ngày, giờ và bác sĩ còn trống."}
          </DialogDescription>
        </DialogHeader>
        <label className="grid gap-2">
          Ngày khám
          <Input
            type="date"
            min={today}
            max={maxDate}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setSelection("");
              setSlots(null);
            }}
          />
        </label>
        {pastDate ? (
          <p role="alert">Chọn ngày từ hôm nay.</p>
        ) : tooFarDate ? (
          <p role="alert">
            Chỉ hỗ trợ dời lịch trong phạm vi tối đa 7 ngày kể từ hôm nay.
          </p>
        ) : error ? (
          <p role="alert">{error}</p>
        ) : !slots ? (
          <p>Đang tải...</p>
        ) : slots.length === 0 ? (
          <p>Không có giờ trống.</p>
        ) : (
          <label className="grid gap-2">
            Giờ và bác sĩ
            <select
              className="rounded-md border p-2"
              value={selection}
              onChange={(e) => setSelection(e.target.value)}
            >
              <option value="">Chọn giờ và bác sĩ</option>
              {slots.map((slot) => (
                <option
                  key={`${slot.doctorId}|${slot.startTime}`}
                  value={`${slot.doctorId}|${slot.startTime}`}
                >
                  {formatDateTime(slot.startTime)} · {slot.doctorDisplayName}
                </option>
              ))}
            </select>
          </label>
        )}
        {requireReason ? (
          <label className="grid gap-2">
            Lý do đổi giờ
            <textarea
              className="min-h-24 rounded-md border p-2"
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        ) : null}
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Đóng
          </Button>
          <Button
            disabled={
              pending ||
              invalidDate ||
              !selection ||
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
