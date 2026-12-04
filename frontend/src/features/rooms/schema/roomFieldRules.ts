import type { RoomType, ServiceCategory } from "@/lib/domain/clinicCategories";
import type { MsgCode } from "@/lib/api/apiError";
import type { RoomServiceOption } from "../types/room";

export type RoomFormValues = {
  name: string;
  type: RoomType | "";
  description: string;
  serviceIds: string[];
};

/** "NAME_FORMAT": tên sai định dạng mã phòng của BE (thông báo riêng, xem ROOM_NAME_FORMAT_TEXT). */
export type RoomFormErrors = Partial<
  Record<
    "name" | "type" | "serviceIds",
    MsgCode | "NAME_FORMAT" | "IMAGING_SERVICE_LIMIT"
  >
>;

export const ROOM_NAME_FORMAT_TEXT =
  "Tên hoặc mã phòng chỉ gồm chữ, số, dấu cách, gạch ngang hoặc gạch dưới, bắt đầu bằng chữ hoặc số, tối đa 64 ký tự.";
export const ROOM_NAME_MAX_LENGTH = 64;
export const ROOM_DESCRIPTION_MAX_LENGTH = 1000;

/** Mã phòng gửi BE là định danh, không có khoảng trắng: đổi thành "-", tên đọc được giữ ở displayLabel (khớp CreateVisitRoomRequest.roomCode). */
export const roomCodeFromLabel = (label: string) =>
  label.trim().replace(/\s+/g, "-");
const ROOM_CODE_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N}_-]{0,63}$/u;

/**
 * Kiểm tra form phòng. Ô bắt buộc trống (tên, loại, dịch vụ) dùng MSG-62 dưới ô.
 * Khi sửa, tên được kiểm tra nếu phòng tạm ngưng; loại luôn chỉ đọc.
 */
export function validateRoomForm(
  values: RoomFormValues,
  mode: "create" | "edit",
): RoomFormErrors {
  const errors: RoomFormErrors = {};
  if (mode === "create") {
    if (!values.name.trim()) errors.name = "MSG-62";
    else if (!ROOM_CODE_PATTERN.test(roomCodeFromLabel(values.name)))
      errors.name = "NAME_FORMAT";
    if (!values.type) errors.type = "MSG-62";
  } else {
    if (!values.name.trim()) errors.name = "MSG-62";
    else if (!ROOM_CODE_PATTERN.test(roomCodeFromLabel(values.name)))
      errors.name = "NAME_FORMAT";
  }
  if (values.type !== "RECEPTION" && values.serviceIds.length === 0)
    errors.serviceIds = "MSG-62";
  else if (values.type === "IMAGING" && values.serviceIds.length > 1)
    errors.serviceIds = "IMAGING_SERVICE_LIMIT";
  return errors;
}

/** Đổi loại phòng: chỉ giữ dịch vụ còn thuộc loại mới (BR-57). */
export function keepServiceIdsOfCategory(
  ids: string[],
  options: RoomServiceOption[],
  category: ServiceCategory,
): string[] {
  const valid = new Set(
    options.filter((o) => o.category === category).map((o) => o.id),
  );
  return ids.filter((id) => valid.has(id));
}
