"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { ROLE_LABELS, STAFF_ROLES, type StaffRole } from "@/lib/domain/clinicRoles";
import { notifyError, notifySuccess } from "@/lib/messages/notify";
import { addDays } from "@/lib/format/formatDate";
import { createShiftBatch, listShifts } from "../api/shiftApi";
import {
  listShiftTemplates,
  type ShiftTemplate,
} from "../api/shiftTemplateApi";
import { SHIFT_MAX_DAYS_AHEAD } from "../schema/shiftFieldRules";
import type { RoomOption, Shift, StaffOption } from "../types/shift";
import { dayMonth, dayMonthYear, weekdayShort } from "../utils/shiftWeekRange";
import {
  previewShiftBatch,
  type ShiftBatchProposal,
} from "../utils/shiftBatchPreview";
import { suggestRoomCategory } from "../utils/suggestRoomCategory";

type ShiftBulkDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  weekStart: string;
  today: string;
  staff: StaffOption[];
  rooms: RoomOption[];
  optionsLoading: boolean;
  optionsError: string | null;
  onRetryOptions: () => void;
  onSaved: () => void;
};

export function ShiftBulkDialog({
  open,
  onOpenChange,
  weekStart,
  today,
  staff,
  rooms,
  optionsLoading,
  optionsError,
  onRetryOptions,
  onSaved,
}: ShiftBulkDialogProps) {
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)),
    [weekStart],
  );
  const [staffId, setStaffId] = useState("");
  const [role, setRole] = useState<StaffRole | "">("");
  const [roomId, setRoomId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [templatesError, setTemplatesError] = useState<string | null>(null);
  const [templateRefresh, setTemplateRefresh] = useState(0);
  const [existingShifts, setExistingShifts] = useState<Shift[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewRefresh, setPreviewRefresh] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading starts when the dialog opens
    setTemplatesLoading(true);
    setTemplatesError(null);
    listShiftTemplates(controller.signal)
      .then(({ items }) => {
        if (!controller.signal.aborted) setTemplates(items);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setTemplatesError("Không tải được mẫu ca. Hãy thử lại.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setTemplatesLoading(false);
      });
    return () => controller.abort();
  }, [open, templateRefresh]);

  const selectedStaff = staff.find((item) => item.staffId === staffId);
  const suggestedCategory = selectedStaff
    ? suggestRoomCategory(selectedStaff.role)
    : null;
  const compatibleRooms = suggestedCategory
    ? rooms.filter((room) => room.category === suggestedCategory)
    : rooms;
  const selectedTemplate = templates.find(
    (item) => item.id === templateId && item.active,
  );
  const proposals = useMemo<ShiftBatchProposal[]>(() => {
    if (!selectedStaff || !roomId || !selectedTemplate) return [];
    return selectedDates.map((date) => ({
      staffId,
      roomId,
      date,
      startTime: selectedTemplate.startsAtLocal.slice(0, 5),
      endTime: selectedTemplate.endsAtLocal.slice(0, 5),
      endDayOffset: selectedTemplate.endDayOffset,
      templateId: selectedTemplate.id,
    }));
  }, [roomId, selectedDates, selectedStaff, selectedTemplate, staffId]);

  useEffect(() => {
    if (!open || proposals.length === 0) {
      return;
    }
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start the preview request when inputs change
    setPreviewLoading(true);
    setPreviewError(null);
    listShifts(
      { from: addDays(weekStart, -1), to: addDays(weekStart, 7) },
      controller.signal,
    )
      .then(({ items }) => {
        if (!controller.signal.aborted) setExistingShifts(items.filter((shift) => shift.segmentStatus !== "CANCELLED"));
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setPreviewError("Không tải được ca hiện có để kiểm tra xung đột.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setPreviewLoading(false);
      });
    return () => controller.abort();
  }, [open, previewRefresh, proposals, weekStart]);

  const preview = useMemo(
    () => previewShiftBatch(proposals, existingShifts),
    [proposals, existingShifts],
  );
  const maximumDate = addDays(today, SHIFT_MAX_DAYS_AHEAD);
  const unavailableDates = selectedDates.some(
    (date) => date < today || date > maximumDate,
  );

  function toggleDate(date: string) {
    setSelectedDates((current) =>
      current.includes(date)
        ? current.filter((item) => item !== date)
        : [...current, date].sort(),
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !selectedStaff ||
      !roomId ||
      !selectedTemplate ||
      selectedDates.length === 0 ||
      preview.conflictCount > 0 ||
      unavailableDates
    )
      return;
    setSaving(true);
    try {
      const result = await createShiftBatch({
        items: proposals.map((item) => ({
          staffId: item.staffId,
          roomId: item.roomId!,
          date: item.date,
          startTime: item.startTime,
          endTime: item.endTime,
          templateId: item.templateId,
        })),
      });
      notifySuccess(
        `Đã xếp ${result.createdCount} ca; bỏ qua ${result.duplicateCount} ca trùng.`,
      );
      onOpenChange(false);
      onSaved();
    } catch (error) {
      notifyError(error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Xếp ca nhiều ngày</DialogTitle>
          <DialogDescription>
            Chọn một nhân viên, phòng và mẫu ca để xếp nhanh nhiều ngày trong
            tuần {dayMonthYear(weekDays[0])}–{dayMonthYear(weekDays[6])}.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={submit}>
          <div className="grid gap-1.5">
            <Label htmlFor="bulk-role">Vai trò</Label>
            <NativeSelect
              id="bulk-role"
              value={role}
              disabled={optionsLoading || saving}
              onChange={(event) => {
                setRole(event.target.value as StaffRole | "");
                setStaffId("");
                setRoomId("");
              }}
            >
              <option value="">Tất cả vai trò</option>
              {STAFF_ROLES.map((item) => (
                <option key={item} value={item}>{ROLE_LABELS[item]}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="bulk-staff">Nhân viên</Label>
            <NativeSelect
              id="bulk-staff"
              required
              value={staffId}
              disabled={optionsLoading || saving}
              onChange={(event) => {
                setStaffId(event.target.value);
                setRoomId("");
              }}
            >
              <option value="">Chọn nhân viên</option>
              {staff.filter((item) => !role || item.role === role).map((item) => (
                <option key={item.staffId} value={item.staffId}>
                  {item.fullName} · {ROLE_LABELS[item.role]}
                </option>
              ))}
            </NativeSelect>
            {role && !optionsLoading && !optionsError && !staff.some((item) => item.role === role) ? (
              <p className="text-sm text-muted-foreground">Không có nhân viên thuộc vai trò này.</p>
            ) : null}
            {optionsError ? (
              <p role="alert" className="text-sm text-destructive">
                {optionsError}{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={onRetryOptions}
                >
                  Thử lại
                </button>
              </p>
            ) : null}
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="bulk-room">Phòng hoặc quầy</Label>
              <NativeSelect
                id="bulk-room"
                required
                value={roomId}
                disabled={!selectedStaff || optionsLoading || saving}
                onChange={(event) => setRoomId(event.target.value)}
              >
                <option value="">Chọn phòng</option>
                {compatibleRooms.map((room) => (
                  <option key={room.roomId} value={room.roomId}>
                    {room.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bulk-template">Mẫu ca</Label>
              <NativeSelect
                id="bulk-template"
                required
                value={templateId}
                disabled={templatesLoading || saving}
                onChange={(event) => setTemplateId(event.target.value)}
              >
                <option value="">Chọn mẫu ca</option>
                {templates
                  .filter((item) => item.active)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.displayName} · {item.startsAtLocal.slice(0, 5)}–
                      {item.endsAtLocal.slice(0, 5)}
                    </option>
                  ))}
              </NativeSelect>
              {templatesError ? (
                <p role="alert" className="text-sm text-destructive">
                  {templatesError}{" "}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => setTemplateRefresh((value) => value + 1)}
                  >
                    Thử lại
                  </button>
                </p>
              ) : null}
            </div>
          </div>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Ngày áp dụng</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {weekDays.map((date) => {
                const disabled = date < today || date > maximumDate || saving;
                return (
                  <label
                    key={date}
                    className={`flex items-center gap-2 rounded-md border p-2 text-sm ${disabled ? "opacity-50" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedDates.includes(date)}
                      disabled={disabled}
                      onChange={() => toggleDate(date)}
                    />
                    <span>
                      {weekdayShort(date)} {dayMonth(date)}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          {selectedDates.length > 0 ? (
            <div
              className="rounded-md border bg-muted/30 p-3 text-sm"
              aria-live="polite"
            >
              <p>
                Sẽ xếp {proposals.length} ca cho{" "}
                {selectedStaff?.fullName ?? "nhân viên đã chọn"}.
              </p>
              {previewLoading ? (
                <p className="mt-1 text-muted-foreground">
                  Đang kiểm tra lịch hiện có…
                </p>
              ) : null}
              {previewError ? (
                <p role="alert" className="mt-1 text-destructive">
                  {previewError}{" "}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => setPreviewRefresh((value) => value + 1)}
                  >
                    Thử lại
                  </button>
                </p>
              ) : null}
              {!previewLoading && !previewError ? (
                <p className="mt-1 text-muted-foreground">
                  {preview.duplicateCount} ca trùng sẽ được bỏ qua;{" "}
                  {preview.conflictCount} xung đột.
                </p>
              ) : null}
              {preview.conflictCount > 0 ? (
                <p role="alert" className="mt-1 text-destructive">
                  Có xung đột nhân viên hoặc phòng. Hãy đổi ngày/phòng trước khi
                  lưu.
                </p>
              ) : null}
              <p className="mt-1 text-muted-foreground">
                Nếu có xung đột mới phát sinh trước lúc lưu, toàn bộ đợt sẽ
                không được ghi.
              </p>
            </div>
          ) : null}
          <div className="flex justify-end gap-2 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              disabled={
                saving ||
                optionsLoading ||
                templatesLoading ||
                previewLoading ||
                Boolean(previewError) ||
                preview.conflictCount > 0 ||
                selectedDates.length === 0 ||
                !staffId ||
                !roomId ||
                !templateId ||
                unavailableDates
              }
            >
              {saving
                ? "Đang xếp ca…"
                : `Xếp ${selectedDates.length || ""} ngày`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
