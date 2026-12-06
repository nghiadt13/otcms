import type { RoomType } from "@/lib/domain/clinicCategories";
import type { StaffRole } from "@/lib/domain/clinicRoles";

/** Loại phòng phù hợp theo vai trò để gợi ý khi xếp ca và lọc danh sách phòng. */
export function suggestRoomCategory(role: StaffRole): RoomType | null {
  switch (role) {
    case "ORTHOPEDIC_DOCTOR":
      return "EXAMINATION";
    case "IMAGING_TECHNICIAN":
      return "IMAGING";
    case "LAB_TECHNICIAN":
      return "LABORATORY";
    case "RECEPTIONIST":
      return "RECEPTION";
    default:
      return null;
  }
}
