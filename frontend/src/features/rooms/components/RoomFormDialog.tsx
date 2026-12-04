"use client";

import { type FormEvent, useState } from "react";
import { FieldError } from "@/components/admin/FieldError";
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
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { isApiError, toFieldErrorMap } from "@/lib/api/apiError";
import {
  ROOM_TYPE_LABELS,
  ROOM_TYPES,
  type RoomType,
} from "@/lib/domain/clinicCategories";
import { formatAppMessage } from "@/lib/messages/appMessages";
import { notifySuccess } from "@/lib/messages/notify";
import { createRoom, updateRoom } from "../api/roomApi";
import { useRoomServiceOptions } from "../hooks/useRoomServiceOptions";
import { ROOM_SAVED_TEXT, notifyRoomError } from "../roomMessages";
import {
  ROOM_DESCRIPTION_MAX_LENGTH,
  ROOM_NAME_FORMAT_TEXT,
  ROOM_NAME_MAX_LENGTH,
  type RoomFormErrors,
  keepServiceIdsOfCategory,
  validateRoomForm,
} from "../schema/roomFieldRules";
import type { Room } from "../types/room";
import { RoomServicePicker } from "./RoomServicePicker";

type RoomFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = thêm phòng mới; có giá trị = sửa (tên và loại chỉ đọc). */
  room: Room | null;
  /** Lưu thành công; cha cập nhật danh sách. */
  onSaved: (room: Room, mode: "create" | "edit") => void;
  /** Phòng không còn (404) khi sửa; cha tải lại danh sách. */
  onGone: () => void;
};

export function RoomFormDialog({
  open,
  onOpenChange,
  room,
  onSaved,
  onGone,
}: RoomFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {room ? `Sửa phòng ${room.name}` : "Thêm phòng hoặc quầy"}
          </DialogTitle>
          <DialogDescription>
            {room
              ? "Chỉ đổi được mô tả và dịch vụ hỗ trợ."
              : "Phòng dịch vụ cần gắn dịch vụ cùng loại; quầy lễ tân không cần dịch vụ."}
          </DialogDescription>
        </DialogHeader>
        {/* Form gắn/gỡ cùng dialog nên state tự đặt lại mỗi lần mở. */}
        <RoomForm
          room={room}
          onCancel={() => onOpenChange(false)}
          onSaved={onSaved}
          onGone={onGone}
        />
      </DialogContent>
    </Dialog>
  );
}

function RoomForm({
  room,
  onCancel,
  onSaved,
  onGone,
}: {
  room: Room | null;
  onCancel: () => void;
  onSaved: RoomFormDialogProps["onSaved"];
  onGone: () => void;
}) {
  const mode = room ? "edit" : "create";
  const [name, setName] = useState(room?.name ?? "");
  const [type, setType] = useState<RoomType | "">(room?.type ?? "");
  const [description, setDescription] = useState(room?.description ?? "");
  const [serviceIds, setServiceIds] = useState<string[]>(
    room?.supportedServices.map((s) => s.id) ?? [],
  );
  const [errors, setErrors] = useState<RoomFormErrors>({});
  const [saving, setSaving] = useState(false);

  // Tải mọi dịch vụ đang cung cấp một lần, lọc theo loại phía client để đổi loại không nháy.
  const all = useRoomServiceOptions(undefined, type !== "RECEPTION");
  const options =
    type && type !== "RECEPTION"
      ? all.options.filter((o) => o.category === type)
      : [];

  function changeType(next: RoomType | "") {
    setType(next);
    setErrors((e) => ({ ...e, type: undefined }));
    // Đổi loại: bỏ mọi dịch vụ không còn khớp (spec 06).
    if (next && next !== "RECEPTION")
      setServiceIds((ids) => keepServiceIdsOfCategory(ids, all.options, next));
    else setServiceIds([]);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validateRoomForm(
      { name, type, description, serviceIds },
      mode,
    );
    setErrors(found);
    if (Object.keys(found).length > 0 || saving) return;

    setSaving(true);
    try {
      const saved = room
        ? await updateRoom(room.id, {
            name: name.trim(),
            description: description.trim(),
            serviceIds,
          })
        : await createRoom({
            name: name.trim(),
            type: type as RoomType,
            description: description.trim(),
            serviceIds,
          });
      notifySuccess(ROOM_SAVED_TEXT);
      onSaved(saved, mode);
      onCancel();
    } catch (err) {
      if (isApiError(err) && err.fieldErrors?.length) {
        setErrors(toFieldErrorMap(err.fieldErrors) as RoomFormErrors);
      } else {
        notifyRoomError(err);
        if (isApiError(err) && err.status === 404) {
          onGone();
          onCancel();
        }
      }
    } finally {
      setSaving(false);
    }
  }

  const fieldMessage = (key: keyof RoomFormErrors) =>
    errors[key] ? (
      <FieldError
        message={
          errors[key] === "NAME_FORMAT"
            ? ROOM_NAME_FORMAT_TEXT
            : errors[key] === "IMAGING_SERVICE_LIMIT"
              ? "Phòng chẩn đoán hình ảnh chỉ được gắn một dịch vụ hỗ trợ."
              : formatAppMessage(errors[key])
        }
      />
    ) : null;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => void handleSubmit(e)}
      noValidate
    >
      <div className="space-y-2">
        <Label htmlFor="room-name">
          {room
            ? room.type === "RECEPTION"
              ? room.status === "UNAVAILABLE"
                ? "Tên hoặc mã quầy"
                : "Tên hoặc mã quầy (chỉ đọc)"
              : room.status === "UNAVAILABLE"
                ? "Tên hoặc mã phòng"
                : "Tên hoặc mã phòng (chỉ đọc)"
            : type === "RECEPTION"
              ? "Tên hoặc mã quầy"
              : "Tên hoặc mã phòng"}
        </Label>
        <Input
          id="room-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={ROOM_NAME_MAX_LENGTH}
          disabled={(room !== null && room.status !== "UNAVAILABLE") || saving}
          aria-invalid={Boolean(errors.name)}
          required={!room}
        />
        {fieldMessage("name")}
      </div>

      <div className="space-y-2">
        <Label htmlFor="room-type">
          {room
            ? room.type === "RECEPTION"
              ? "Loại quầy (chỉ đọc)"
              : "Loại phòng (chỉ đọc)"
            : "Loại phòng"}
        </Label>
        <NativeSelect
          id="room-type"
          className="w-full"
          value={type}
          onChange={(e) => changeType(e.target.value as RoomType | "")}
          disabled={Boolean(room) || saving}
          aria-invalid={Boolean(errors.type)}
        >
          <NativeSelectOption value="">Chọn loại phòng</NativeSelectOption>
          {ROOM_TYPES.map((c) => (
            <NativeSelectOption key={c} value={c}>
              {ROOM_TYPE_LABELS[c]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {fieldMessage("type")}
      </div>

      <div className="space-y-2">
        <Label htmlFor="room-description">Mô tả</Label>
        <Textarea
          id="room-description"
          rows={3}
          value={description}
          maxLength={ROOM_DESCRIPTION_MAX_LENGTH}
          disabled={saving}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      {type === "RECEPTION" ? (
        <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          Quầy lễ tân dùng để phân ca cho nhân viên lễ tân, không cần gắn dịch
          vụ.
        </p>
      ) : (
        <div
          className="space-y-2"
          role="group"
          aria-labelledby="room-services-label"
        >
          <Label id="room-services-label">Dịch vụ hỗ trợ</Label>
          {type === "IMAGING" && (
            <p className="text-sm text-muted-foreground">
              Chọn một dịch vụ cho phòng chẩn đoán hình ảnh.
            </p>
          )}
          <RoomServicePicker
            hasCategory={Boolean(type)}
            options={options}
            loading={all.loading}
            error={all.error}
            onRetry={all.reload}
            selectedIds={serviceIds}
            currentServices={room?.supportedServices}
            onChange={(ids) => {
              setServiceIds(ids);
              setErrors((e) => ({ ...e, serviceIds: undefined }));
            }}
            disabled={saving}
            invalid={Boolean(errors.serviceIds)}
            singleSelect={type === "IMAGING"}
          />
          {fieldMessage("serviceIds")}
        </div>
      )}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={saving}
        >
          Hủy
        </Button>
        <Button
          type="submit"
          disabled={saving || all.loading || Boolean(all.error)}
        >
          {saving
            ? "Đang lưu..."
            : room
              ? "Lưu thay đổi"
              : type === "RECEPTION"
                ? "Thêm quầy lễ tân"
                : "Thêm phòng"}
        </Button>
      </DialogFooter>
    </form>
  );
}
