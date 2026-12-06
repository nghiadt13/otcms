"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarDays, Clock3 } from "lucide-react";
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
import {
  ROLE_LABELS,
  STAFF_ROLES,
  type StaffRole,
} from "@/lib/domain/clinicRoles";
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
  today,
  staff,
  rooms,
  optionsLoading,
  optionsError,
  onRetryOptions,
  onSaved,
}: ShiftBulkDialogProps) {
  const maximumDate = addDays(today, SHIFT_MAX_DAYS_AHEAD);
  const upcomingDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => addDays(today, index)).filter(
        (date) => date <= maximumDate,
      ),
    [maximumDate, today],
  );
  const dateRangeEnd = upcomingDays[upcomingDays.length - 1] ?? today;
  const [staffId, setStaffId] = useState("");
  const [role, setRole] = useState<StaffRole | "">("");
  const [roomId, setRoomId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [selectedDateState, setSelectedDates] = useState<string[]>([]);
  const selectedDates = useMemo(
    () => selectedDateState.filter((date) => upcomingDays.includes(date)),
    [selectedDateState, upcomingDays],
  );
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
  const staffForRole = role
    ? staff.filter((item) => item.role === role)
    : staff;
  const suggestedCategory = selectedStaff
    ? suggestRoomCategory(selectedStaff.role)
    : null;
  const compatibleRooms = suggestedCategory
    ? rooms.filter((room) => room.category === suggestedCategory)
    : rooms;
  const selectedRoom = compatibleRooms.find((room) => room.roomId === roomId);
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
      { from: addDays(today, -1), to: addDays(dateRangeEnd, 1) },
      controller.signal,
    )
      .then(({ items }) => {
        if (!controller.signal.aborted)
          setExistingShifts(
            items.filter((shift) => shift.segmentStatus !== "CANCELLED"),
          );
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setPreviewError("Không tải được ca hiện có để kiểm tra xung đột.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setPreviewLoading(false);
      });
    return () => controller.abort();
  }, [dateRangeEnd, open, previewRefresh, proposals, today]);

  const preview = useMemo(
    () => previewShiftBatch(proposals, existingShifts),
    [proposals, existingShifts],
  );
  const submissionBlocker = saving
    ? "Đang xếp ca…"
    : optionsLoading
      ? "Đang tải danh sách nhân viên và phòng…"
      : templatesLoading
        ? "Đang tải mẫu ca…"
        : !selectedStaff
          ? "Chọn nhân viên để tiếp tục."
          : !selectedRoom
            ? "Chọn phòng hoặc quầy phù hợp."
            : !selectedTemplate
              ? "Chọn mẫu ca đang sử dụng."
              : selectedDates.length === 0
                ? "Chọn ít nhất một ngày áp dụng."
                : previewLoading
                  ? "Đang kiểm tra lịch hiện có…"
                  : previewError
                    ? "Tải lại lịch hiện có trước khi xếp ca."
                    : preview.conflictCount > 0
                      ? "Đổi ngày hoặc phòng để xử lý xung đột."
                      : null;

  function toggleDate(date: string) {
    setSelectedDates((current) =>
      current.filter((item) => upcomingDays.includes(item)).includes(date)
        ? current
            .filter((item) => upcomingDays.includes(item))
            .filter((item) => item !== date)
        : [
            ...current.filter((item) => upcomingDays.includes(item)),
            date,
          ].sort(),
    );
  }

  function selectAllUpcomingDates() {
    setSelectedDates(upcomingDays);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !selectedStaff ||
      !roomId ||
      !selectedTemplate ||
      selectedDates.length === 0 ||
      preview.conflictCount > 0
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
      <DialogContent className="flex max-h-[min(92dvh,900px)] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="shrink-0 border-b px-5 py-4 pr-12 sm:px-6 sm:py-5">
          <DialogTitle className="text-lg">Xếp ca nhiều ngày</DialogTitle>
          <DialogDescription className="max-w-3xl leading-relaxed">
            Chọn nhân viên, nơi làm việc, mẫu ca và ngày áp dụng trong 7 ngày
            tính từ hôm nay, từ {dayMonthYear(today)} đến{" "}
            {dayMonthYear(dateRangeEnd)}.
          </DialogDescription>
        </DialogHeader>

        <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            <div className="grid gap-5 md:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] md:items-start md:gap-8">
              <div className="grid content-start gap-5">
                <section
                  aria-labelledby="bulk-staff-heading"
                  className="grid gap-3"
                >
                  <div>
                    <h2
                      id="bulk-staff-heading"
                      className="text-sm font-semibold"
                    >
                      Nhân viên
                    </h2>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid content-start gap-1.5">
                      <Label htmlFor="bulk-role">Lọc theo vai trò</Label>
                      <NativeSelect
                        id="bulk-role"
                        className="w-full [&>select]:h-11 [&>select]:text-base"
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
                          <option key={item} value={item}>
                            {ROLE_LABELS[item]}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>

                    <div className="grid content-start gap-1.5">
                      <Label htmlFor="bulk-staff">Nhân viên</Label>
                      <NativeSelect
                        id="bulk-staff"
                        required
                        className="w-full [&>select]:h-11 [&>select]:text-base"
                        value={staffId}
                        disabled={optionsLoading || saving}
                        onChange={(event) => {
                          setStaffId(event.target.value);
                          setRoomId("");
                        }}
                      >
                        <option value="">Chọn nhân viên</option>
                        {staffForRole.map((item) => (
                          <option key={item.staffId} value={item.staffId}>
                            {item.fullName} · {ROLE_LABELS[item.role]}
                          </option>
                        ))}
                      </NativeSelect>
                      {optionsLoading ? (
                        <p
                          className="text-xs text-muted-foreground"
                          role="status"
                        >
                          Đang tải danh sách nhân viên…
                        </p>
                      ) : null}
                      {!optionsLoading &&
                      !optionsError &&
                      staffForRole.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {role
                            ? "Không có nhân viên thuộc vai trò này."
                            : "Chưa có nhân viên khả dụng."}
                        </p>
                      ) : null}
                      {optionsError ? (
                        <div
                          className="flex flex-wrap items-center gap-1 text-sm text-destructive"
                          role="alert"
                        >
                          <span>{optionsError}</span>
                          <Button
                            type="button"
                            variant="link"
                            className="min-h-11 px-1 text-destructive"
                            onClick={onRetryOptions}
                          >
                            Thử tải lại
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </section>

                <section
                  aria-labelledby="bulk-place-heading"
                  className="grid gap-3"
                >
                  <div>
                    <h2
                      id="bulk-place-heading"
                      className="text-sm font-semibold"
                    >
                      Phòng và mẫu ca
                    </h2>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid content-start gap-1.5">
                      <Label htmlFor="bulk-room">Phòng hoặc quầy</Label>
                      <NativeSelect
                        id="bulk-room"
                        required
                        className="w-full [&>select]:h-11 [&>select]:text-base"
                        value={roomId}
                        disabled={
                          !selectedStaff ||
                          optionsLoading ||
                          saving ||
                          compatibleRooms.length === 0
                        }
                        onChange={(event) => setRoomId(event.target.value)}
                      >
                        <option value="">
                          {selectedStaff && compatibleRooms.length === 0
                            ? "Không có phòng phù hợp"
                            : "Chọn phòng hoặc quầy"}
                        </option>
                        {compatibleRooms.map((room) => (
                          <option key={room.roomId} value={room.roomId}>
                            {room.name}
                          </option>
                        ))}
                      </NativeSelect>
                      {!selectedStaff ? (
                        <p className="text-xs text-muted-foreground">
                          Chọn nhân viên trước để lọc phòng phù hợp.
                        </p>
                      ) : compatibleRooms.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          Không có phòng hoặc quầy phù hợp với vai trò này.
                        </p>
                      ) : null}
                    </div>

                    <div className="grid content-start gap-1.5">
                      <Label htmlFor="bulk-template">Mẫu ca</Label>
                      <NativeSelect
                        id="bulk-template"
                        required
                        className="w-full [&>select]:h-11 [&>select]:text-base"
                        value={templateId}
                        disabled={
                          templatesLoading ||
                          saving ||
                          !templates.some((item) => item.active)
                        }
                        onChange={(event) => setTemplateId(event.target.value)}
                      >
                        <option value="">Chọn mẫu ca</option>
                        {templates
                          .filter((item) => item.active)
                          .map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.displayName} ·{" "}
                              {item.startsAtLocal.slice(0, 5)}–
                              {item.endsAtLocal.slice(0, 5)}
                            </option>
                          ))}
                      </NativeSelect>
                      {templatesLoading ? (
                        <p
                          className="text-xs text-muted-foreground"
                          role="status"
                        >
                          Đang tải mẫu ca…
                        </p>
                      ) : null}
                      {!templatesLoading &&
                      !templatesError &&
                      !templates.some((item) => item.active) ? (
                        <p className="text-xs text-muted-foreground">
                          Chưa có mẫu ca đang sử dụng.
                        </p>
                      ) : null}
                      {templatesError ? (
                        <div
                          className="flex flex-wrap items-center gap-1 text-sm text-destructive"
                          role="alert"
                        >
                          <span>{templatesError}</span>
                          <Button
                            type="button"
                            variant="link"
                            className="min-h-11 px-1 text-destructive"
                            onClick={() =>
                              setTemplateRefresh((value) => value + 1)
                            }
                          >
                            Thử tải lại
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                  {selectedTemplate ? (
                    <div className="flex items-start gap-3 rounded-lg bg-secondary/60 px-4 py-3">
                      <Clock3
                        className="mt-0.5 size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <p className="text-sm leading-relaxed">
                        <span className="font-medium">
                          {selectedTemplate.displayName}
                        </span>
                        {" · "}
                        <span className="tabular-nums">
                          {selectedTemplate.startsAtLocal.slice(0, 5)}–
                          {selectedTemplate.endsAtLocal.slice(0, 5)}
                        </span>
                        {" · "}
                        Mỗi lượt {selectedTemplate.slotDurationMinutes} phút.
                      </p>
                    </div>
                  ) : null}
                </section>
              </div>
              <div className="grid content-start gap-4">
                <section
                  aria-labelledby="bulk-days-heading"
                  className="grid gap-3"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <CalendarDays
                          className="size-4 text-primary"
                          aria-hidden="true"
                        />
                        <h2
                          id="bulk-days-heading"
                          className="text-sm font-semibold"
                        >
                          Ngày áp dụng
                        </h2>
                      </div>
                      <p
                        className="mt-1 text-sm text-muted-foreground"
                        aria-live="polite"
                      >
                        {selectedDates.length > 0
                          ? `${selectedDates.length} ngày đã chọn`
                          : "Chọn một hoặc nhiều ngày"}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1 sm:gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        className="min-h-11 px-2 sm:px-3"
                        disabled={upcomingDays.length === 0 || saving}
                        onClick={selectAllUpcomingDates}
                      >
                        Chọn tất cả
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="min-h-11 px-2 sm:px-3"
                        disabled={selectedDates.length === 0 || saving}
                        onClick={() => setSelectedDates([])}
                      >
                        Bỏ chọn
                      </Button>
                    </div>
                  </div>
                  <fieldset>
                    <legend className="sr-only">Chọn ngày áp dụng</legend>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {upcomingDays.map((date) => {
                        const disabled = saving;
                        const selected = selectedDates.includes(date);
                        return (
                          <label
                            key={date}
                            className={`flex min-h-16 cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 ${disabled ? "cursor-not-allowed border-border bg-muted/40 text-muted-foreground" : selected ? "border-primary bg-secondary/60" : "border-border bg-background hover:bg-muted/40"}`}
                          >
                            <input
                              type="checkbox"
                              className="mt-0.5 size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                              checked={selected}
                              disabled={disabled}
                              aria-label={`${weekdayShort(date)} ${dayMonth(date)}`}
                              onChange={() => toggleDate(date)}
                            />
                            <span className="min-w-0">
                              <span className="block font-medium">
                                {weekdayShort(date)}
                              </span>
                              <span className="block tabular-nums">
                                {dayMonth(date)}
                              </span>
                              {date === today ? (
                                <span className="mt-0.5 block text-xs font-medium text-primary">
                                  Hôm nay
                                </span>
                              ) : null}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                </section>

                {selectedDates.length > 0 ? (
                  <section
                    aria-labelledby="bulk-review-heading"
                    className="grid gap-2 rounded-lg border bg-muted/30 p-3 sm:p-4"
                    aria-live="polite"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2
                        id="bulk-review-heading"
                        className="text-sm font-semibold"
                      >
                        Kiểm tra trước khi xếp
                      </h2>
                      {selectedStaff && selectedRoom && selectedTemplate ? (
                        <span className="text-sm font-medium">
                          {proposals.length} ca dự kiến
                        </span>
                      ) : null}
                    </div>
                    <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">
                          Nhân viên
                        </dt>
                        <dd className="mt-0.5 break-words text-sm font-medium">
                          {selectedStaff?.fullName ?? "Chưa chọn"}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">
                          Phòng hoặc quầy
                        </dt>
                        <dd className="mt-0.5 break-words text-sm font-medium">
                          {selectedRoom?.name ?? "Chưa chọn"}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">
                          Mẫu ca
                        </dt>
                        <dd className="mt-0.5 break-words text-sm font-medium">
                          {selectedTemplate
                            ? `${selectedTemplate.displayName} · ${selectedTemplate.startsAtLocal.slice(0, 5)}–${selectedTemplate.endsAtLocal.slice(0, 5)}`
                            : "Chưa chọn"}
                        </dd>
                      </div>
                    </dl>
                    <div>
                      <p className="text-xs text-muted-foreground">
                        Ngày đã chọn
                      </p>
                      <ul className="mt-1.5 flex flex-wrap gap-2">
                        {selectedDates.map((date) => (
                          <li
                            key={date}
                            className="rounded-md border bg-background px-2.5 py-1.5 text-sm tabular-nums"
                          >
                            {weekdayShort(date)} {dayMonth(date)}
                          </li>
                        ))}
                      </ul>
                    </div>
                    {selectedStaff && selectedRoom && selectedTemplate ? (
                      <div className="border-t pt-2 text-sm">
                        {previewLoading ? (
                          <p className="text-muted-foreground" role="status">
                            Đang kiểm tra lịch hiện có…
                          </p>
                        ) : null}
                        {previewError ? (
                          <div
                            className="flex flex-wrap items-center gap-1 text-destructive"
                            role="alert"
                          >
                            <span>{previewError}</span>
                            <Button
                              type="button"
                              variant="link"
                              className="min-h-11 px-1 text-destructive"
                              onClick={() =>
                                setPreviewRefresh((value) => value + 1)
                              }
                            >
                              Thử tải lại
                            </Button>
                          </div>
                        ) : null}
                        {!previewLoading && !previewError ? (
                          <div className="flex flex-wrap gap-x-6 gap-y-1">
                            <p>
                              Ca trùng sẽ bỏ qua:{" "}
                              <strong>{preview.duplicateCount}</strong>
                            </p>
                            <p>
                              Xung đột cần xử lý:{" "}
                              <strong>{preview.conflictCount}</strong>
                            </p>
                          </div>
                        ) : null}
                        {preview.conflictCount > 0 ? (
                          <p className="mt-2 text-destructive" role="alert">
                            Đổi ngày hoặc phòng để xử lý xung đột trước khi xếp.
                          </p>
                        ) : null}
                        <p className="mt-2 text-xs text-muted-foreground">
                          Nếu xung đột mới phát sinh trước khi lưu, toàn bộ đợt
                          sẽ không được ghi.
                        </p>
                      </div>
                    ) : (
                      <p className="border-t pt-2 text-sm text-muted-foreground">
                        Chọn nhân viên, phòng và mẫu ca để kiểm tra trùng lịch
                        và xung đột.
                      </p>
                    )}
                  </section>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-3 border-t bg-background px-4 py-3 sm:flex-row sm:items-center sm:px-6">
            <p
              className="flex-1 text-sm text-muted-foreground"
              aria-live="polite"
            >
              {submissionBlocker ?? "Thông tin đã sẵn sàng để xếp ca."}
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={saving}
                onClick={() => onOpenChange(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className="min-h-11"
                disabled={Boolean(submissionBlocker)}
              >
                {saving
                  ? "Đang xếp ca…"
                  : selectedDates.length > 0
                    ? `Xếp ${selectedDates.length} ngày`
                    : "Chọn ngày để xếp"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
