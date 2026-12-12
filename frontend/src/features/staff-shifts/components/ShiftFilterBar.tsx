"use client";

import { Button } from "@/components/ui/button";
import { FilterBar } from "@/components/admin/FilterBar";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { useShiftRoomFilterOptions } from "../hooks/useShiftRoomFilterOptions";
import { suggestRoomCategory } from "../utils/suggestRoomCategory";
import {
  ROLE_LABELS,
  STAFF_ROLES,
  type StaffRole,
} from "@/lib/domain/clinicRoles";
import type { ShiftFilters } from "../hooks/useShiftWeek";
import type { RoomOption, StaffOption } from "../types/shift";
import { StaffPickerCombobox } from "./StaffPickerCombobox";

type ShiftFilterBarProps = {
  filters: ShiftFilters;
  staff: StaffOption[];
  rooms: RoomOption[];
  optionsLoading: boolean;
  optionsError: string | null;
  onRetryOptions: () => void;
  onChange: (patch: ShiftFilters) => void;
};

/** Lọc theo nhân viên, vai trò, phòng. Đổi vai trò thì bỏ nhân viên khác vai trò. */
export function ShiftFilterBar({
  filters,
  staff,
  rooms,
  optionsLoading,
  optionsError,
  onRetryOptions,
  onChange,
}: ShiftFilterBarProps) {
  const selectedStaff = staff.find((s) => s.staffId === filters.staffId);
  const roleRoomCategory = filters.role
    ? suggestRoomCategory(filters.role)
    : null;
  const roomOptions = useShiftRoomFilterOptions(roleRoomCategory, rooms);

  function changeRole(value: string) {
    const role = (value || undefined) as StaffRole | undefined;
    const keepStaff = !role || !selectedStaff || selectedStaff.role === role;
    const nextRoomCategory = role ? suggestRoomCategory(role) : null;
    const selectedRoom = rooms.find((room) => room.roomId === filters.roomId);
    const keepRoom =
      !filters.roomId ||
      !role ||
      !nextRoomCategory ||
      selectedRoom?.category === nextRoomCategory;

    onChange({
      role,
      ...(!keepStaff ? { staffId: undefined } : {}),
      ...(!keepRoom ? { roomId: undefined } : {}),
    });
  }

  return (
    <FilterBar>
      <div className="grid w-full gap-1 sm:w-auto">
        <Label
          htmlFor="shift-filter-staff"
          className="text-xs text-muted-foreground"
        >
          Nhân viên
        </Label>
        <StaffPickerCombobox
          id="shift-filter-staff"
          allowAll
          staff={
            filters.role ? staff.filter((s) => s.role === filters.role) : staff
          }
          value={filters.staffId}
          onChange={(staffId) => onChange({ staffId })}
          loading={optionsLoading}
          error={optionsError}
          onRetry={onRetryOptions}
        />
      </div>
      <div
        role="tablist"
        aria-label="Vai trò ca trực"
        className="flex flex-wrap gap-2"
      >
        {STAFF_ROLES.map((role) => (
          <Button
            variant="outline"
            type="button"
            role="tab"
            key={role}
            aria-selected={filters.role === role}
            className="rounded-lg border px-3 py-2 text-sm aria-selected:bg-secondary"
            onClick={() => changeRole(role)}
          >
            {ROLE_LABELS[role]}
          </Button>
        ))}
      </div>
      <div className="grid w-full gap-1 sm:w-auto">
        <Label
          htmlFor="shift-filter-room"
          className="text-xs text-muted-foreground"
        >
          Phòng
        </Label>
        <NativeSelect
          id="shift-filter-room"
          className="w-full sm:w-52"
          value={filters.roomId ?? ""}
          disabled={roomOptions.loading || Boolean(roomOptions.error)}
          onChange={(event) =>
            onChange({ roomId: event.target.value || undefined })
          }
        >
          <option value="">
            {filters.role ? "Tất cả phòng phù hợp" : "Tất cả phòng"}
          </option>
          {roomOptions.rooms.map((room) => (
            <option key={room.roomId} value={room.roomId}>
              {room.name}
            </option>
          ))}
        </NativeSelect>
        {roomOptions.loading ? (
          <p className="text-xs text-muted-foreground">
            Đang tải phòng phù hợp…
          </p>
        ) : roomOptions.error ? (
          <div className="flex items-center gap-2 text-xs text-destructive">
            <span>{roomOptions.error}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-auto px-1 py-0"
              onClick={roomOptions.retry}
            >
              Thử lại
            </Button>
          </div>
        ) : filters.role && roomOptions.rooms.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Không có phòng phù hợp với vai trò này.
          </p>
        ) : null}
      </div>
    </FilterBar>
  );
}
