"use client";

import { FieldError } from "@/components/admin/FieldError";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { ROOM_TYPE_LABELS, type RoomType } from "@/lib/domain/clinicCategories";
import { ROLE_LABELS } from "@/lib/domain/clinicRoles";
import { addDaysIso } from "@/lib/domain/dateRules";
import {
  SHIFT_MAX_DAYS_AHEAD,
  SHIFT_STEP_MINUTES,
  describeShiftFieldError,
  type ShiftFormErrors,
  type ShiftFormValues,
} from "../schema/shiftFieldRules";
import type { Shift, StaffOption } from "../types/shift";
import type { ShiftTemplate } from "../api/shiftTemplateApi";
import { StaffPickerCombobox } from "./StaffPickerCombobox";

export type RoomChoice = {
  roomId: string;
  label: string;
};

type ShiftFormFieldsProps = {
  /** Sửa ca: nhân viên chỉ đọc. */
  editing: Shift | null;
  values: ShiftFormValues;
  errors: ShiftFormErrors;
  today: string;
  staff: StaffOption[];
  optionsLoading: boolean;
  optionsError: string | null;
  onRetryOptions: () => void;
  roomChoices: RoomChoice[];
  templates: ShiftTemplate[];
  templatesLoading: boolean;
  templatesError: string | null;
  suggestedCategory: RoomType | null;
  disabled: boolean;
  onChange: (patch: Partial<ShiftFormValues>) => void;
  onStaffChange: (staffId: string | undefined) => void;
  onRoomChange: (roomId: string) => void;
  onTemplateChange: (templateId: string) => void;
};

/** Các ô của dialog thêm/sửa ca; không giữ state, form cha quản lý. */
export function ShiftFormFields({
  editing,
  values,
  errors,
  today,
  staff,
  optionsLoading,
  optionsError,
  onRetryOptions,
  roomChoices,
  templates,
  templatesLoading,
  templatesError,
  suggestedCategory,
  disabled,
  onChange,
  onStaffChange,
  onRoomChange,
  onTemplateChange,
}: ShiftFormFieldsProps) {
  const err = (field: keyof ShiftFormValues) =>
    errors[field] ? describeShiftFieldError(field, errors[field]) : null;

  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="shift-template">Mẫu ca</Label>
        <NativeSelect
          id="shift-template"
          className="w-full"
          value={values.templateId ?? ""}
          disabled={disabled || templatesLoading}
          onChange={(event) => onTemplateChange(event.target.value)}
        >
          <option value="">Tùy chỉnh giờ</option>
          {templates.map((template) => (
            <option
              key={template.id}
              value={template.id}
              disabled={!template.active && template.id !== editing?.templateId}
            >
              {template.displayName} ({template.startsAtLocal.slice(0, 5)}–
              {template.endsAtLocal.slice(0, 5)})
              {!template.active ? " · Đã ngừng" : ""}
            </option>
          ))}
        </NativeSelect>
        {templatesLoading ? (
          <p className="text-xs text-muted-foreground">Đang tải mẫu ca…</p>
        ) : null}
        {templatesError ? (
          <p role="alert" className="text-xs text-destructive">
            {templatesError}
          </p>
        ) : null}
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="shift-staff">Nhân viên</Label>
        {editing ? (
          <p id="shift-staff" className="text-sm">
            {editing.staffName}
            <span className="text-muted-foreground">
              {" "}
              · {ROLE_LABELS[editing.role]} (chỉ đọc)
            </span>
          </p>
        ) : (
          <>
            <StaffPickerCombobox
              id="shift-staff"
              staff={staff}
              value={values.staffId || undefined}
              onChange={onStaffChange}
              loading={optionsLoading}
              error={optionsError}
              onRetry={onRetryOptions}
              invalid={Boolean(errors.staffId)}
              disabled={disabled}
            />
            <FieldError message={err("staffId")} />
          </>
        )}
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="shift-date">Ngày</Label>
        <Input
          id="shift-date"
          type="date"
          min={today}
          max={addDaysIso(today, SHIFT_MAX_DAYS_AHEAD)}
          value={values.date}
          disabled={disabled}
          aria-invalid={Boolean(errors.date)}
          onChange={(event) => onChange({ date: event.target.value })}
        />
        <FieldError message={err("date")} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="shift-start">Bắt đầu</Label>
          <Input
            id="shift-start"
            type="time"
            step={SHIFT_STEP_MINUTES * 60}
            value={values.startTime}
            disabled={disabled}
            aria-invalid={Boolean(errors.startTime)}
            className="tabular-nums"
            onChange={(event) => onChange({ startTime: event.target.value })}
          />
          <FieldError message={err("startTime")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="shift-end">Kết thúc</Label>
          <Input
            id="shift-end"
            type="time"
            step={SHIFT_STEP_MINUTES * 60}
            value={values.endTime}
            disabled={disabled}
            aria-invalid={Boolean(errors.endTime)}
            className="tabular-nums"
            onChange={(event) => onChange({ endTime: event.target.value })}
          />
          <FieldError message={err("endTime")} />
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="shift-room">Phòng hoặc quầy</Label>
        <NativeSelect
          id="shift-room"
          className="w-full"
          value={values.roomId}
          disabled={disabled}
          aria-invalid={Boolean(errors.roomId)}
          onChange={(event) => onRoomChange(event.target.value)}
        >
          <option value="">Chọn phòng hoặc quầy</option>
          {roomChoices.map((room) => (
            <option key={room.roomId} value={room.roomId}>
              {room.label}
            </option>
          ))}
        </NativeSelect>
        {suggestedCategory === "RECEPTION" && roomChoices.length === 0 ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              Chưa có quầy lễ tân đang hoạt động. Tạo quầy trong mục Phòng và
              quầy, sau đó tải lại danh sách.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || optionsLoading}
              onClick={onRetryOptions}
            >
              {optionsLoading ? "Đang tải quầy..." : "Tải lại danh sách quầy"}
            </Button>
          </div>
        ) : null}
        {suggestedCategory ? (
          <p className="text-xs text-muted-foreground">
            Đã lọc danh sách theo vai trò:{" "}
            {ROOM_TYPE_LABELS[suggestedCategory].toLowerCase()}.
          </p>
        ) : null}
        <FieldError message={err("roomId")} />
      </div>
    </div>
  );
}
